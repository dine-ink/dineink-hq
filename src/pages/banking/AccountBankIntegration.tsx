import { useTabParam } from "@/hooks/useTabParam";
import { BuildingLibraryIcon } from "@heroicons/react/24/outline";
import { PageContainer, PageHeader } from "@/design";
import BankAccountsTab from "./BankAccountsTab";
import UpiTab from "./UpiTab";
import TransactionsTab from "./TransactionsTab";
import PaymentAnalyticsTab from "./PaymentAnalyticsTab";
import TabStrip from "@/components/common/TabStrip";

const TABS = ["Bank Accounts", "UPI", "Transactions", "Payment Analytics"] as const;
type Tab = (typeof TABS)[number];

// Account & Bank Integration — a records/reference hub for the restaurant's
// bank accounts and UPI collection details, manual bank-transaction entries,
// and a best-effort reconciliation helper against existing bills/vendor
// payments. None of this is a live bank-feed or payment-gateway connection;
// see the captions on each tab for exactly what is and isn't automated.
export default function AccountBankIntegration() {
  const [activeTab, setActiveTab] = useTabParam<Tab>(TABS, "Bank Accounts");

  return (
    <PageContainer>
      <PageHeader
        icon={<BuildingLibraryIcon className="h-5 w-5 text-white" />}
        title="Account & Bank Integration"
        subtitle="Bank account records, UPI collection setup, manual transaction log, and reconciliation"
        actions={
          <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
        }
      />

      {/* The tabs draw their own bordered panels, so this region is just the
          scroll container — a white card wrapping cards was one border too
          many, and its p-5 pushed every tab in from the page edge. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {activeTab === "Bank Accounts" && <BankAccountsTab />}
        {activeTab === "UPI" && <UpiTab />}
        {activeTab === "Transactions" && <TransactionsTab />}
        {activeTab === "Payment Analytics" && <PaymentAnalyticsTab />}
      </div>
    </PageContainer>
  );
}
