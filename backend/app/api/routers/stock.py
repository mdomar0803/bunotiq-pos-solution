"""The stock reads: the levels projection and the movement ledger.

Two views of the same stock:

- `GET /stock` is the **projection** — what is on hand right now.
- `GET /stock/{batch_id}/movements` is the **ledger** — the append-only
  history of how it got that way.

The reserved quantity is served alongside the on-hand and available
figures, because the POS ignores it today (F-32) and the stock page
shows a Reserved column it does not honour.
"""

import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response

from app.core.csv_download import csv_response
from app.core.errors import ApiError
from app.database.session import SessionDep
from app.dependencies.auth import CurrentUser, RequirePermission
from app.schemas.stock import (
    ExpiringBatchSummary,
    LocationSummary,
    StockLevelSummary,
    StockMovementSummary,
)
from app.services import stock_service
from app.services.stock_status_service import StockStatus

router = APIRouter(prefix="/stock", tags=["stock"])

_view_stock = RequirePermission("stock.view")


@router.get(
    "",
    response_model=list[StockLevelSummary],
    dependencies=[Depends(_view_stock)],
    summary="The stock levels",
)
async def list_stock(
    session: SessionDep,
    user: CurrentUser,
    location_id: Annotated[uuid.UUID | None, Query()] = None,
    medicine_id: Annotated[uuid.UUID | None, Query()] = None,
    category_id: Annotated[uuid.UUID | None, Query()] = None,
    batch_status: Annotated[str | None, Query(max_length=20)] = None,
    stock_status: Annotated[StockStatus | None, Query()] = None,
    expiry_before: Annotated[date | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> list[StockLevelSummary]:
    """The stock levels.

    On-hand, reserved and available are **three distinct figures**. The
    available figure is the sellable one — on-hand minus reserved.

    `stock_status` is a **closed set** — `in_stock`, `low` or
    `out_of_stock` — so an unrecognised value is a `422` rather than a
    filter that quietly returns everything. `low` selects the rows of a
    medicine at or below its reorder level (the medicine's total
    available, summed over every batch) — the same definition the
    medicine list and the dashboard's `low_stock_count` use.
    """
    rows, _total = await stock_service.list_stock_levels(
        session,
        location_id=location_id,
        medicine_id=medicine_id,
        category_id=category_id,
        batch_status=batch_status,
        stock_status=stock_status,
        expiry_before=expiry_before,
        page=page,
        page_size=page_size,
    )
    return [StockLevelSummary(**row) for row in rows]


@router.get(
    "/export",
    dependencies=[Depends(_view_stock)],
    summary="The stock levels as CSV",
)
async def export_stock(
    session: SessionDep,
    user: CurrentUser,
    location_id: Annotated[uuid.UUID | None, Query()] = None,
    medicine_id: Annotated[uuid.UUID | None, Query()] = None,
    category_id: Annotated[uuid.UUID | None, Query()] = None,
    batch_status: Annotated[str | None, Query(max_length=20)] = None,
    stock_status: Annotated[StockStatus | None, Query()] = None,
    expiry_before: Annotated[date | None, Query()] = None,
) -> Response:
    """The stock levels as CSV, with the same filters as `GET /stock`.

    The export is the **list on screen** — the same filters, the same
    rows — read in full rather than one page's worth, so nothing on the
    shelf disappears from the download without a human seeing it.

    The read is a **single call** with one large page rather than a
    paged loop: the ordering (`medicine name`, `expiry date`,
    `location`) has no unique tiebreak, so a loop that yielded to a row
    moving between pages could duplicate it or skip it. The stock
    levels table is bounded — one row per (batch, location) pair — so
    one generous page reads it whole.
    """
    columns = [
        "medicine_code",
        "medicine_name",
        "batch_number",
        "expiry_date",
        "batch_status",
        "location_name",
        "quantity_on_hand",
        "quantity_reserved",
        "quantity_available",
        "last_counted_at",
    ]
    levels, _total = await stock_service.list_stock_levels(
        session,
        location_id=location_id,
        medicine_id=medicine_id,
        category_id=category_id,
        batch_status=batch_status,
        stock_status=stock_status,
        expiry_before=expiry_before,
        page=1,
        page_size=10000,
    )
    rows = [
        {
            "medicine_code": level["medicine"]["medicine_code"],
            "medicine_name": level["medicine"]["name"],
            "batch_number": level["batch"]["batch_number"],
            "expiry_date": level["batch"]["expiry_date"],
            "batch_status": level["batch"]["status"],
            "location_name": level["location"]["name"],
            "quantity_on_hand": level["quantity_on_hand"],
            "quantity_reserved": level["quantity_reserved"],
            "quantity_available": level["quantity_available"],
            "last_counted_at": level["last_counted_at"],
        }
        for level in levels
    ]

    return csv_response("stock-levels.csv", columns, rows)


@router.get(
    "/locations",
    response_model=list[LocationSummary],
    dependencies=[Depends(_view_stock)],
    summary="The stock locations",
)
async def list_stock_locations(
    session: SessionDep,
    user: CurrentUser,
) -> list[LocationSummary]:
    """Every active stock location."""
    rows = await stock_service.list_locations(session)
    return [LocationSummary(**row) for row in rows]


@router.get(
    "/expiring",
    response_model=list[ExpiringBatchSummary],
    dependencies=[Depends(_view_stock)],
    summary="The batches about to expire",
)
async def list_expiring_batches(
    session: SessionDep,
    user: CurrentUser,
    within_days: Annotated[int, Query(ge=1, le=3650)] = 90,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 25,
) -> list[ExpiringBatchSummary]:
    """The batches that expire soon.

    The expiry report's read. Only the batches still marked `active` are
    returned — an expired batch has already been written off.
    """
    rows, _total = await stock_service.list_expiring_batches(
        session,
        within_days=within_days,
        page=page,
        page_size=page_size,
    )
    return [ExpiringBatchSummary(**row) for row in rows]


@router.get(
    "/expiring/export",
    dependencies=[Depends(_view_stock)],
    summary="The batches about to expire as CSV",
)
async def export_expiring_batches(
    session: SessionDep,
    user: CurrentUser,
    within_days: Annotated[int, Query(ge=1, le=3650)] = 90,
) -> Response:
    """The batches about to expire as CSV, with the same `within_days`.

    The export is the expiry report's read — the same window, the same
    active-only rule — read in full rather than one page's worth, so a
    batch about to expire cannot vanish from the download because it
    fell on the wrong page.

    The read is a **single call** with one large page rather than a
    paged loop: `list_expiring_batches` orders by expiry date and
    medicine name, neither unique, so a loop that yielded to rows
    moving between pages could duplicate a batch or skip one.
    """
    columns = [
        "medicine_code",
        "medicine_name",
        "batch_number",
        "expiry_date",
        "days_remaining",
        "quantity_on_hand",
        "quantity_available",
    ]
    batches, _total = await stock_service.list_expiring_batches(
        session,
        within_days=within_days,
        page=1,
        page_size=10000,
    )
    rows = [
        {
            "medicine_code": batch["medicine"]["medicine_code"],
            "medicine_name": batch["medicine"]["name"],
            "batch_number": batch["batch_number"],
            "expiry_date": batch["expiry_date"],
            "days_remaining": batch["days_remaining"],
            "quantity_on_hand": batch["quantity_on_hand"],
            "quantity_available": batch["quantity_available"],
        }
        for batch in batches
    ]

    return csv_response("expiring-batches.csv", columns, rows)


@router.get(
    "/{batch_id}/movements",
    response_model=list[StockMovementSummary],
    dependencies=[Depends(_view_stock)],
    summary="The movement ledger for a batch",
)
async def list_batch_movements(
    batch_id: uuid.UUID,
    session: SessionDep,
    user: CurrentUser,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[StockMovementSummary]:
    """The ledger for one batch, newest first.

    The append-only history. Each movement carries the balance before and
    after, so the history reconstructs without reference to the projection.
    """
    if not await stock_service.batch_exists(session, batch_id):
        raise ApiError("batch.not_found", "The batch was not found.")

    rows, _total = await stock_service.list_batch_movements(
        session, batch_id, page=page, page_size=page_size
    )
    return [StockMovementSummary(**row) for row in rows]
