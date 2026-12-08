import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { Provider } from "react-redux";
import { attachedItemsLabel, useAddOns } from "./useAddOns";
import { authenticatedState, makeTestStore } from "@/test/test-utils";
import { notify } from "@/utils/notify";
import { confirmAction } from "@/utils/confirmAction";

vi.mock("@/utils/notify", () => ({ notify: vi.fn(), notifySuccess: vi.fn() }));
// No ConfirmProvider is mounted for a bare renderHook, and confirmAction
// declines when it finds no sink — so an unmocked delete test would assert on a
// delete that never ran.
vi.mock("@/utils/confirmAction", () => ({ confirmAction: vi.fn(async () => true) }));

/**
 * Pressing Add with nothing typed used to return silently, which read as a
 * button that did not work. These pin the message that replaced the silence,
 * and that nothing is sent to the server in that case.
 */

const GROUPS = [{ id: 7, name: "Extra Toppings", options: [], menuItems: [] }];

const fetchMock = vi.fn(
  async (_input: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify({ success: true, data: GROUPS }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
);

/**
 * The methods that actually reached the network. RTK Query hands `fetch` a
 * Request object and no `init`, so the method has to be read off the Request —
 * a filter on `init?.method` silently matches nothing.
 */
const postedMethods = () =>
  fetchMock.mock.calls
    .map(([input, init]) =>
      input instanceof Request ? input.method : (init?.method ?? "GET"),
    )
    .filter((m) => m.toUpperCase() === "POST");

const render = () => {
  const store = makeTestStore(authenticatedState());
  const Wrapper = ({ children }: { children: ReactNode }) => createElement(Provider, { store, children });
  return renderHook(() => useAddOns(), { wrapper: Wrapper });
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  vi.mocked(notify).mockClear();
  vi.mocked(confirmAction).mockClear();
  vi.mocked(confirmAction).mockResolvedValue(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useAddOns validation", () => {
  it("asks for a group name when Add Group is triggered with the field empty", async () => {
    const hook = render();
    await act(() => hook.result.current.createGroup());
    expect(notify).toHaveBeenCalledWith("Enter a name for the add-on group first.", "warning");
    // Read off the Request, not off `init`: RTK Query passes a Request object
    // as the only argument, so `init` is always undefined and the old
    // `init?.method === "POST"` filter matched nothing whatever happened —
    // this assertion passed even if the request had gone out.
    expect(postedMethods()).toHaveLength(0);
  });

  it("names both missing option fields and the group they are for", async () => {
    const hook = render();
    await vi.waitFor(() => expect(hook.result.current.addOnGroups).toHaveLength(1));
    await act(() => hook.result.current.addOption(7));
    expect(notify).toHaveBeenCalledWith(
      'Enter an option name and a price to add an option for "Extra Toppings".',
      "warning",
    );
  });

  it("names only the field that is missing", async () => {
    const hook = render();
    await vi.waitFor(() => expect(hook.result.current.addOnGroups).toHaveLength(1));
    act(() => hook.result.current.setNewOptionForm({ 7: { name: "Extra Cheese", price: "" } }));
    await act(() => hook.result.current.addOption(7));
    expect(notify).toHaveBeenCalledWith('Enter a price to add an option for "Extra Toppings".', "warning");
  });

  it("rejects a negative price", async () => {
    const hook = render();
    await vi.waitFor(() => expect(hook.result.current.addOnGroups).toHaveLength(1));
    act(() => hook.result.current.setNewOptionForm({ 7: { name: "Extra Cheese", price: "-5" } }));
    await act(() => hook.result.current.addOption(7));
    expect(notify).toHaveBeenCalledWith('The price for "Extra Toppings" must be a number of 0 or more.', "warning");
  });
});

/**
 * "0 items attached" was printed whether the group had no attachments or the
 * payload simply had not carried the relation. Both sentences read as fact, and
 * attaching happens on another tab — so the wrong one would never be caught
 * from here. These pin that absent and empty now say different things.
 */
describe("attachedItemsLabel", () => {
  it("counts the attachments when the relation is present", () => {
    expect(attachedItemsLabel({ menuItems: [{ menuItemId: 11 }, { menuItemId: 12 }] })).toBe(
      "2 items attached",
    );
  });

  it("keeps the singular for exactly one", () => {
    expect(attachedItemsLabel({ menuItems: [{ menuItemId: 11 }] })).toBe("1 item attached");
  });

  it("says zero only when the relation is there and empty", () => {
    expect(attachedItemsLabel({ menuItems: [] })).toBe("0 items attached");
  });

  it("does not claim zero when the relation is missing", () => {
    expect(attachedItemsLabel({ id: 7, name: "Extra Toppings" })).toBe("attachments not loaded");
    expect(attachedItemsLabel({ menuItems: null })).toBe("attachments not loaded");
    expect(attachedItemsLabel(undefined)).toBe("attachments not loaded");
  });
});

describe("useAddOns group drafts", () => {
  it("drops the half-typed option when its group is deleted", async () => {
    const hook = render();
    await vi.waitFor(() => expect(hook.result.current.addOnGroups).toHaveLength(1));
    act(() => hook.result.current.setNewOptionForm({ 7: { name: "Extra Cheese", price: "40" } }));
    await act(() => hook.result.current.deleteGroup(7));
    // Not merely emptied — gone, so a group re-created into id 7 starts blank.
    expect(hook.result.current.newOptionForm).not.toHaveProperty("7");
  });

  it("keeps the draft when the delete fails, because the group is still on screen", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const method = input instanceof Request ? input.method : init?.method;
        return method === "DELETE"
          ? new Response(JSON.stringify({ success: false }), {
              status: 500,
              headers: { "Content-Type": "application/json" },
            })
          : new Response(JSON.stringify({ success: true, data: GROUPS }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
      }),
    );
    const hook = render();
    await vi.waitFor(() => expect(hook.result.current.addOnGroups).toHaveLength(1));
    act(() => hook.result.current.setNewOptionForm({ 7: { name: "Extra Cheese", price: "40" } }));
    await act(() => hook.result.current.deleteGroup(7));
    expect(notify).toHaveBeenCalledWith("Failed to delete that add-on group");
    expect(hook.result.current.newOptionForm[7]).toEqual({ name: "Extra Cheese", price: "40" });
  });
});

/**
 * The name field's Enter handler and the Add Group button used to disagree
 * about the same empty input: Enter warned, the button was inert. Both read
 * this now, so there is only one answer to disagree with.
 */
describe("useAddOns canCreateGroup", () => {
  it("is false for an empty field and for whitespace alone", () => {
    const hook = render();
    expect(hook.result.current.canCreateGroup).toBe(false);
    act(() => hook.result.current.setNewGroupName("   "));
    expect(hook.result.current.canCreateGroup).toBe(false);
  });

  it("is true once there is a name to send", () => {
    const hook = render();
    act(() => hook.result.current.setNewGroupName("Extra Toppings"));
    expect(hook.result.current.canCreateGroup).toBe(true);
  });
});
