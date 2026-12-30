import { AppShell } from "@/components/layout/app-shell";
import { SessionProvider } from "@/components/auth/session-provider";
import { BusinessSettingsProvider } from "@/components/settings/business-settings-provider";

export default function DashboardLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <SessionProvider>
      <BusinessSettingsProvider>
        <AppShell>{children}</AppShell>
      </BusinessSettingsProvider>
    </SessionProvider>
  );
}
