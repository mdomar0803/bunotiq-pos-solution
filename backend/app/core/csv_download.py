"""The CSV rendering shared by every export endpoint.

The figures are written **as they came** — the decimal strings, not
reformatted numbers. A CSV that re-renders `48250.00` as `48250` is a CSV
that has lost the two decimals, and a spreadsheet will then read it as a
different number.

The columns are the **stable snake_case field names** the JSON answers
with, not display labels: a spreadsheet that a macro reads must not
change its headers when the interface language changes.
"""

import csv
import io
import re

from fastapi import Response

#: Characters allowed in a `Content-Disposition` filename. Anything else
#: is folded to `_`, so a filename can neither break the header nor carry
#: a path.
_SAFE_FILENAME = re.compile(r"[^A-Za-z0-9._-]+")


def safe_filename(name: str) -> str:
    """The filename as the header can carry it."""
    folded = _SAFE_FILENAME.sub("_", name).strip("_")
    return folded or "export.csv"


def csv_response(
    filename: str,
    columns: list[str],
    rows: list[dict[str, object]],
) -> Response:
    """The rows as a CSV download.

    Unknown keys are ignored and missing keys render empty, so a caller
    can hand the row dicts it already has and pick the columns it wants.
    """
    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=columns, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({column: row.get(column, "") for column in columns})

    return Response(
        content=buffer.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": (
                f'attachment; filename="{safe_filename(filename)}"'
            )
        },
    )
