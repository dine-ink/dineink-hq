import { describe, expect, it } from "vitest";
import { MemoryRouter, useLocation } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useTabParam } from "./useTabParam";

const TABS = ["Bank Accounts", "UPI", "Transactions"] as const;

function Page() {
  const [tab, setTab] = useTabParam(TABS, "Bank Accounts");
  const location = useLocation();
  return (
    <div>
      <p>Active: {tab}</p>
      <p>URL: {location.search}</p>
      <button onClick={() => setTab("UPI")}>go upi</button>
    </div>
  );
}

const renderAt = (route: string) =>
  render(
    <MemoryRouter initialEntries={[route]}>
      <Page />
    </MemoryRouter>,
  );

describe("useTabParam", () => {
  it("opens the tab named in ?tab=", () => {
    renderAt("/dashboard/banking?tab=UPI");
    expect(screen.getByText("Active: UPI")).toBeInTheDocument();
  });

  it("shows the fallback and writes it into the URL when the parameter is missing or unknown", () => {
    renderAt("/dashboard/banking?quest=upi&tab=Nonsense");
    expect(screen.getByText("Active: Bank Accounts")).toBeInTheDocument();
    // Other parameters survive; the tab is corrected in place.
    expect(screen.getByText("URL: ?quest=upi&tab=Bank+Accounts")).toBeInTheDocument();
  });

  it("changes the URL when the tab changes", async () => {
    const user = userEvent.setup();
    renderAt("/dashboard/banking");
    await user.click(screen.getByRole("button", { name: "go upi" }));
    expect(screen.getByText("Active: UPI")).toBeInTheDocument();
    expect(screen.getByText("URL: ?tab=UPI")).toBeInTheDocument();
  });
});
