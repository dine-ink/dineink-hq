import { useState } from "react";
import { useTabParam } from "@/hooks/useTabParam";
import { useAppSelector } from "@/store";
import {
  useGetWhatsAppTemplatesQuery,
  useGetWhatsAppLogsQuery,
} from "@/store/api/whatsappApi";
import { ChatBubbleLeftRightIcon, PaperAirplaneIcon } from "@heroicons/react/24/outline";
import {
  PageContainer,
  PageHeader,
  MetricCard,
  LoadingOverlay,
  Button,
  StatusChip,
  DataTable,
  type DataTableColumn,
  type ChipStatus,
} from "@/design";
import SendWhatsAppDialog from "@/components/common/SendWhatsAppDialog";
import TemplatesPanel, { type WhatsAppTemplate } from "./TemplatesPanel";
import BulkSendPanel from "./BulkSendPanel";
import TabStrip from "@/components/common/TabStrip";
import { Panel } from "@/components/common/dashboardUi";

const TABS = ["Bulk Send", "Templates", "Message Log"] as const;
type Tab = (typeof TABS)[number];

type TemplateType =
  | "CUSTOMER_MARKETING"
  | "VENDOR_EBILL"
  | "VENDOR_PAYMENT"
  | "GST_UPDATE";

interface WhatsAppMessageLog {
  id: number;
  restaurantId: number;
  branchId: number | null;
  direction: string;
  recipientPhone: string;
  templateType: TemplateType;
  message: string;
  payload?: unknown;
  status: "SENT" | "FAILED";
  relatedEntityType?: string | null;
  relatedEntityId?: number | null;
  createdAt: string;
}

const TEMPLATE_LABEL: Record<TemplateType, string> = {
  CUSTOMER_MARKETING: "Customer Marketing",
  VENDOR_EBILL: "Vendor e-Bill",
  VENDOR_PAYMENT: "Vendor Payment",
  GST_UPDATE: "GST Update",
};

const STATUS_CHIP: Record<WhatsAppMessageLog["status"], ChipStatus> = {
  SENT: "success",
  FAILED: "danger",
};

/** How many log rows the page asks for. Also what the tiles are counted over. */
const LOG_LIMIT = 200;

/** A timestamp, or a dash — `new Date("nonsense")` renders "Invalid Date". */
const logTime = (value: string) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
};

function truncate(text: string, max = 60) {
  if (!text) return "—";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

// A read-only log viewer over GET /api/whatsapp/:restaurantId, plus a
// generic "Send Message" entry point that reuses the same
// SendWhatsAppDialog the Customers page uses for per-customer messages.
// Everything here is scoped to the currently selected branch, matching how
// every other analytics/log page in the app (Kitchen, Compliance, ...)
// re-fetches on branch change.
export default function WhatsAppCenter() {
  const { user } = useAppSelector((s) => s.auth);
  const { selectedBranch } = useAppSelector((s) => s.branch);

  const [activeTab, setActiveTab] = useTabParam<Tab>(TABS, "Bulk Send");
  const [sendOpen, setSendOpen] = useState(false);

  /**
   * Templates and the send log.
   *
   * Three effects became two queries.
   *
   * The template list was fetched here and handed to TemplatesPanel with an
   * `onRefetch` callback threaded back up, because the panel does the writing
   * and this component owned the list. The tag replaces that callback: the
   * panel invalidates, this updates, nothing passes between them.
   *
   * The third effect refetched the log whenever the Message Log tab opened, so
   * that "a bulk send made moments ago on the other tab shows up". The send
   * invalidates the log tag now, so it shows up without anyone watching the
   * tab.
   *
   * The AbortController is gone as well — cancelling a superseded request is
   * what the query subscription already does.
   */
  const { data: templates = [], isFetching: templatesLoading } =
    useGetWhatsAppTemplatesQuery(user?.restaurantId as number, {
      skip: !user?.restaurantId,
    });

  const {
    data: logs = [],
    isFetching: loading,
    isError: error,
    refetch: refetchLogs,
  } = useGetWhatsAppLogsQuery(
    {
      restaurantId: user?.restaurantId as number,
      branchId: selectedBranch?.id,
      limit: LOG_LIMIT,
    },
    { skip: !user?.restaurantId },
  );

  /**
   * Counted over what was fetched, which is the most recent LOG_LIMIT rows —
   * not the whole history. The tile said "all logged messages" underneath a
   * figure that stops at the cap, so a restaurant with five thousand sends read
   * "200". The label now says what the number is, and flags when it is a floor
   * rather than a total.
   */
  const total = logs.length;
  const sent = logs.filter((l) => l.status === "SENT").length;
  const failed = logs.filter((l) => l.status === "FAILED").length;
  const atLimit = total >= LOG_LIMIT;

  const columns: DataTableColumn<WhatsAppMessageLog>[] = [
    {
      key: "recipientPhone",
      header: "Recipient Phone",
      render: (row) => <span className="font-semibold text-gray-900">{row.recipientPhone}</span>,
    },
    {
      key: "templateType",
      header: "Template Type",
      render: (row) => (
        <span className="text-gray-600">{TEMPLATE_LABEL[row.templateType] || row.templateType}</span>
      ),
    },
    {
      key: "message",
      header: "Message",
      render: (row) => <span className="text-gray-600">{truncate(row.message)}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span
          className={`flex items-center gap-1.5 text-[11px] font-semibold ${
            row.status === "SENT" ? "text-emerald-700" : "text-red-600"
          }`}
        >
          <span
            className={`h-2 w-2 shrink-0 ${row.status === "SENT" ? "bg-emerald-600" : "bg-red-600"}`}
          />
          {row.status}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Sent At",
      className: "whitespace-nowrap tabular-nums text-gray-500",
      render: (row) => logTime(row.createdAt),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        icon={<ChatBubbleLeftRightIcon className="h-5 w-5 text-white" />}
        title="WhatsApp Center"
        subtitle="Demo mode — messages sent here are logged for records only, not actually delivered over WhatsApp yet"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <TabStrip tabs={TABS} value={activeTab} onChange={setActiveTab} />
            {/* This dialog was mounted with no way to open it — `sendOpen`
                started false and `setSendOpen` was only ever called by its own
                onClose. The comment at the top of this file described a
                "generic Send Message entry point", and the log's empty state
                told people to use a button that was not on the page. */}
            <Button
              variant="outline"
              size="sm"
              leftIcon={<PaperAirplaneIcon className="h-3.5 w-3.5" />}
              onClick={() => setSendOpen(true)}
            >
              Send Message
            </Button>
          </div>
        }
      />

      {activeTab === "Bulk Send" && <BulkSendPanel templates={templates} />}

      {activeTab === "Templates" && (
        <TemplatesPanel templates={templates} loading={templatesLoading} />
      )}

      {activeTab === "Message Log" && (
        loading ? (
          <LoadingOverlay label="Loading WhatsApp message log..." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 xl:grid-cols-3">
              <MetricCard
                label={atLimit ? `Messages (latest ${LOG_LIMIT})` : "Total Messages"}
                value={atLimit ? `${total}+` : total}
                sub={atLimit ? `the cap — older messages are not counted` : "all logged messages"}
                status="info"
              />
              <MetricCard label="Sent" value={sent} sub="mock-delivered successfully" status="success" />
              <MetricCard label="Failed" value={failed} sub="mock-send failures" status="danger" />
            </div>

            <Panel
              title="Message Log"
              trailing={
                <span className="text-[10px] text-gray-500">
                  Most recent {LOG_LIMIT} messages for{" "}
                  {selectedBranch?.id ? "this branch" : "all branches"}
                </span>
              }
            >
              <DataTable
                columns={columns}
                rows={logs} pageSize={10} rowNoun="messages"
                rowKey={(row) => row.id}
                error={error}
                onRetry={() => refetchLogs()}
                emptyTitle="No WhatsApp messages yet"
                emptyDescription="Messages sent from the Customers page, a bulk send, or the Send Message button above will show up here."
              />
            </Panel>
          </>
        )
      )}

      <SendWhatsAppDialog
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        templateType="CUSTOMER_MARKETING"
        onSent={() => refetchLogs()}
      />
    </PageContainer>
  );
}
