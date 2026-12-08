import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { properties } from "./data";
import { tokenPaymentKey, tokenPaymentSimulation } from "./token-payment-model";
import type { TokenPaymentSimulation } from "./token-payment-model";
import {
  docuscoutEnabled,
  docuscoutHosted,
  currentDemoSession,
  resetHostedDemo,
  docuScoutApi,
} from "./docuscout-api";
import type { CanonicalRequest } from "./docuscout-api";
import {
  acceptQuote,
  deliverWork,
  reviewWorkDelivery,
  appendUniqueTasks,
  tasksForDelivery,
  tasksForPassport,
} from "./marketplace-model";
import type { DemoTask, DemoQuote, WorkRequest } from "./marketplace-model";
export type Order = {
  id: string;
  serviceId: string;
  propertyId: string;
  brief: string;
  kind: "order" | "inquiry";
  createdAt: string;
  deliveredAt?: string;
  reviewedAt?: string;
  tasksAddedAt?: string;
};
export type Listing = {
  name: string;
  company: string;
  category: string;
  price: string;
  description: string;
  region: string;
};
type DemoState = {
  tokenPayments: Record<string, TokenPaymentSimulation>;
  activePropertyId: string;
  projectTasks: DemoTask[];
  workRequests: WorkRequest[];
  drafts: Record<string, { brief: string; timing: string }>;
  saved: string[];
  orders: Order[];
  tasks: string[];
  listing: Listing | null;
  listingSubmitted: boolean;
  membership: string;
  joined: string[];
};
const initial: DemoState = {
  tokenPayments: {},
  activePropertyId: "cedar-grove",
  projectTasks: [],
  workRequests: [],
  drafts: {},
  saved: [],
  orders: [],
  tasks: ["cedar-grove:brief"],
  listing: null,
  listingSubmitted: false,
  membership: "Steward",
  joined: [],
};
function storageKey() {
  return docuscoutHosted
    ? `lightspace-hosted-demo-v1:${currentDemoSession()?.sessionId || "uninitialized"}`
    : docuscoutEnabled
      ? "lightspace-docuscout-demo-v1"
      : document.documentElement.dataset.portable === "true"
        ? "lightspace-portable-demo-v1"
        : "lightspace-demo-v1";
}
function read(): DemoState {
  try {
    const p = JSON.parse(localStorage.getItem(storageKey()) || "null");
    if (
      p &&
      Array.isArray(p.saved) &&
      p.saved.every((s: unknown) => typeof s === "string") &&
      Array.isArray(p.orders) &&
      p.orders.every(
        (o: Order) =>
          o &&
          typeof o.id === "string" &&
          typeof o.serviceId === "string" &&
          typeof o.propertyId === "string" &&
          typeof o.brief === "string" &&
          ["order", "inquiry"].includes(o.kind),
      ) &&
      Array.isArray(p.tasks) &&
      Array.isArray(p.joined) &&
      typeof p.membership === "string"
    )
      return {
        ...initial,
        ...p,
        tokenPayments: p.tokenPayments && typeof p.tokenPayments === "object" && !Array.isArray(p.tokenPayments) ? Object.fromEntries(Object.entries(p.tokenPayments).filter(([,v]) => v && typeof v === "object" && (v as TokenPaymentSimulation).mode === "illustrative" && (v as TokenPaymentSimulation).settlement === "not_connected" && (v as TokenPaymentSimulation).tokenAmount === null)) : {},
        activePropertyId: properties.some((x) => x.id === p.activePropertyId)
          ? p.activePropertyId
          : initial.activePropertyId,
        projectTasks: Array.isArray(p.projectTasks)
          ? p.projectTasks.filter(
              (t: DemoTask) =>
                t &&
                typeof t.id === "string" &&
                typeof t.propertyId === "string" &&
                typeof t.title === "string",
            )
          : [],
        workRequests: Array.isArray(p.workRequests)
          ? p.workRequests.filter(
              (r: WorkRequest) =>
                r &&
                typeof r.id === "string" &&
                typeof r.propertyId === "string" &&
                typeof r.brief === "string" &&
                typeof r.serviceId === "string",
            )
          : [],
        drafts:
          p.drafts && typeof p.drafts === "object" && !Array.isArray(p.drafts)
            ? p.drafts
            : {},
      };
  } catch {
    /* A fresh session still works when storage is unavailable. */
  }
  return initial;
}
const Context = createContext<ReturnType<typeof useDemoState> | null>(null);
function useDemoState() {
  const [state, setState] = useState<DemoState>(read);
  const [toast, setToast] = useState("");
  const [serverLoading, setServerLoading] = useState(docuscoutEnabled);
  const [serverError, setServerError] = useState("");
  useEffect(() => {
    try {
      localStorage.setItem(storageKey(), JSON.stringify(state));
    } catch {
      /* Browser-local state remains available for this session. */
    }
  }, [state]);
  useEffect(() => {
    if (toast) {
      const timer = window.setTimeout(() => setToast(""), 4200);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  function syncServerRequest(record: CanonicalRequest) {
    setState((s) => {
      const workRequests = [
        ...s.workRequests.filter((r) => r.id !== record.id),
        record,
      ];
      let projectTasks = s.projectTasks;
      let tasks = s.tasks;
      if (record.accepted) {
        projectTasks = appendUniqueTasks(projectTasks, [
          {
            id: record.accepted.id,
            propertyId: record.propertyId,
            requestId: record.id,
            title: `Review delivery: ${record.accepted.quote.provider}`,
            owner: "Project team",
            phase: "Demo work order",
          },
        ]);
        const taskId = `${record.propertyId}:${record.accepted.id}`;
        if (record.delivery?.reviewedAt && !tasks.includes(taskId))
          tasks = [...tasks, taskId];
      }
      return { ...s, workRequests, projectTasks, tasks };
    });
  }
  function syncServerOrder(order: Order) {
    setState((s) => ({
      ...s,
      orders: [order, ...s.orders.filter((o) => o.id !== order.id)],
      projectTasks: order.tasksAddedAt
        ? appendUniqueTasks(
            s.projectTasks,
            tasksForDelivery(order.propertyId, order.id),
          )
        : s.projectTasks,
    }));
  }
  async function refreshServerState() {
    if (!docuscoutEnabled) return;
    setServerLoading(true);
    setServerError("");
    try {
      const [groups, orders] = await Promise.all([
        Promise.all(
          properties.map((p) =>
            docuScoutApi<CanonicalRequest[]>(`/requests?propertyId=${p.id}`),
          ),
        ),
        docuscoutHosted
          ? docuScoutApi<Order[]>("/orders")
          : Promise.resolve([]),
      ]);
      const records = groups.flat();
      if (docuscoutHosted) {
        setState((s) => {
          const ownsSource = (r: WorkRequest) =>
            orders.some(
              (o) => o.id === r.sourceOrderId && o.propertyId === r.propertyId,
            );
          const workRequests = [
            ...s.workRequests.filter(
              (r) =>
                !(r as Partial<CanonicalRequest>).engine &&
                ownsSource(r) &&
                !records.some((x) => x.id === r.id),
            ),
            ...records,
          ];
          let projectTasks = s.projectTasks.filter(
            (t) => !t.id.startsWith("delivery:") && !t.id.startsWith("work:"),
          );
          const validDeliveryTasks = new Set(orders.filter(o => o.tasksAddedAt)
            .flatMap(o => tasksForDelivery(o.propertyId, o.id).map(t => `${t.propertyId}:${t.id}`)));
          let tasks = s.tasks.filter(id => !id.includes(":work:") &&
            (!id.includes(":delivery:") || validDeliveryTasks.has(id)));
          for (const o of orders)
            if (o.tasksAddedAt)
              projectTasks = appendUniqueTasks(
                projectTasks,
                tasksForDelivery(o.propertyId, o.id),
              );
          for (const r of records)
            if (r.accepted) {
              projectTasks = appendUniqueTasks(projectTasks, [
                {
                  id: r.accepted.id,
                  propertyId: r.propertyId,
                  requestId: r.id,
                  title: `Review delivery: ${r.accepted.quote.provider}`,
                  owner: "Project team",
                  phase: "Demo work order",
                },
              ]);
              if (r.delivery?.reviewedAt)
                tasks.push(`${r.propertyId}:${r.accepted.id}`);
            }
          return {
            ...s,
            tokenPayments: Object.fromEntries(Object.entries(s.tokenPayments).filter(([key]) => records.some(r => tokenPaymentKey(r) === key))),
            orders: [
              ...s.orders.filter(
                (o) => o.serviceId !== "land-review" || o.kind !== "order",
              ),
              ...orders,
            ],
            workRequests,
            projectTasks,
            tasks,
          };
        });
      } else records.forEach(syncServerRequest);
    } catch (e) {
      setServerError((e as Error).message);
    } finally {
      setServerLoading(false);
    }
  }
  useEffect(() => {
    void refreshServerState();
  }, []);
  function toggleSave(id: string) {
    setState((s) => ({
      ...s,
      saved: s.saved.includes(id)
        ? s.saved.filter((x) => x !== id)
        : [...s.saved, id],
    }));
    setToast(
      state.saved.includes(id)
        ? "Removed from your collection"
        : "Saved to your collection",
    );
  }
  async function addOrder(
    order: Omit<Order, "id" | "createdAt">,
    requestedId?: string,
  ) {
    const id = requestedId || crypto.randomUUID();
    if (
      docuscoutHosted &&
      order.serviceId === "land-review" &&
      order.kind === "order"
    ) {
      const saved = await docuScoutApi<Order>("/orders", "POST", {
        ...order,
        id,
      });
      syncServerOrder(saved);
      return saved.id;
    }
    setState((s) => ({
      ...s,
      orders: [
        { ...order, id, createdAt: new Date().toISOString() },
        ...s.orders,
      ],
    }));
    return id;
  }
  function selectProperty(id: string) {
    if (properties.some((p) => p.id === id))
      setState((s) =>
        s.activePropertyId === id ? s : { ...s, activePropertyId: id },
      );
  }
  async function receiveDelivery(id: string) {
    if (
      docuscoutHosted &&
      state.orders.find((o) => o.id === id)?.serviceId === "land-review"
    ) {
      try {
        syncServerOrder(
          await docuScoutApi<Order>(
            `/orders/${encodeURIComponent(id)}/sample-delivery`,
            "POST",
            { confirm: true },
          ),
        );
      } catch (e) {
        setToast((e as Error).message);
      }
      return;
    }
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) =>
        o.id === id &&
        ((o.serviceId === "land-review" && o.kind === "order") ||
          o.serviceId === "pipesxyz-property-passport") &&
        !o.deliveredAt
          ? { ...o, deliveredAt: new Date().toISOString() }
          : o,
      ),
    }));
    setToast("Sample delivery added to this demo request.");
  }
  function reviewPassport(id: string) {
    setState((s) => ({
      ...s,
      orders: s.orders.map((o) =>
        o.id === id &&
        o.serviceId === "pipesxyz-property-passport" &&
        o.deliveredAt &&
        !o.reviewedAt
          ? { ...o, reviewedAt: new Date().toISOString() }
          : o,
      ),
    }));
    setToast("Sample passport reviewed in this browser.");
  }
  async function addDeliveryTasks(id: string) {
    if (
      docuscoutHosted &&
      state.orders.find((o) => o.id === id)?.serviceId === "land-review"
    ) {
      try {
        syncServerOrder(
          await docuScoutApi<Order>(
            `/orders/${encodeURIComponent(id)}/project-actions`,
            "POST",
            { confirm: true },
          ),
        );
      } catch (e) {
        setToast((e as Error).message);
      }
      return;
    }
    setState((s) => {
      const order = s.orders.find(
        (o) =>
          o.id === id &&
          o.deliveredAt &&
          (o.serviceId === "land-review" ||
            (o.serviceId === "pipesxyz-property-passport" && o.reviewedAt)),
      );
      if (!order || order.tasksAddedAt) return s;
      return {
        ...s,
        projectTasks: appendUniqueTasks(
          s.projectTasks,
          order.serviceId === "pipesxyz-property-passport"
            ? tasksForPassport(order.propertyId, order.id)
            : tasksForDelivery(order.propertyId, order.id),
        ),
        orders: s.orders.map((o) =>
          o.id === id ? { ...o, tasksAddedAt: new Date().toISOString() } : o,
        ),
      };
    });
    setToast("Three demo actions are in your project task list.");
  }
  function startWorkRequest(sourceOrderId: string) {
    const order = state.orders.find(
      (o) => o.id === sourceOrderId && o.deliveredAt,
    );
    if (!order) return null;
    const existing = state.workRequests.find(
      (r) => r.sourceOrderId === sourceOrderId,
    );
    if (existing) return existing.id;
    const id = `followup:${sourceOrderId}`;
    const request: WorkRequest = {
      id,
      sourceOrderId,
      propertyId: order.propertyId,
      serviceId: "water",
      brief:
        "Help us scope a site visit and identify the evidence needed for our next project decision. The BirdEye Farm sample contains no verified measurements. Please agree the scope before any work starts.",
      createdAt: new Date().toISOString(),
    };
    setState((s) =>
      s.workRequests.some((r) => r.id === id)
        ? s
        : { ...s, workRequests: [...s.workRequests, request] },
    );
    return id;
  }
  function saveQuote(
    id: string,
    serviceId: string,
    brief: string,
    quote: DemoQuote,
  ) {
    setState((s) => ({
      ...s,
      workRequests: s.workRequests.map((r) =>
        r.id === id && !r.accepted ? { ...r, serviceId, brief, quote } : r,
      ),
    }));
  }
  function acceptWorkQuote(id: string, quoteId: string) {
    setState((s) => {
      const workRequests = s.workRequests.map((r) =>
        r.id === id ? acceptQuote(r, quoteId, new Date().toISOString()) : r,
      );
      const r = workRequests.find((r) => r.id === id);
      if (!r?.accepted) return s;
      const task: DemoTask = {
        id: r.accepted.id,
        requestId: r.id,
        propertyId: r.propertyId,
        title: `Review delivery: ${r.accepted.quote.provider}`,
        owner: "Project team",
        phase: "Demo work order",
      };
      return {
        ...s,
        workRequests,
        projectTasks: appendUniqueTasks(s.projectTasks, [task]),
      };
    });
    setToast("Demo work order saved. No provider contacted or payment taken.");
  }
  function simulateWorkDelivery(id: string) {
    setState((s) => ({
      ...s,
      workRequests: s.workRequests.map((r) =>
        r.id === id ? deliverWork(r, new Date().toISOString()) : r,
      ),
    }));
    setToast(
      "Illustrative specialist delivery added. No actual work performed.",
    );
  }
  function reviewSpecialistDelivery(id: string) {
    setState((s) => {
      const workRequests = s.workRequests.map((r) =>
        r.id === id ? reviewWorkDelivery(r, new Date().toISOString()) : r,
      );
      const r = workRequests.find((r) => r.id === id);
      if (!r?.delivery?.reviewedAt || !r.accepted) return s;
      const taskId = `${r.propertyId}:${r.accepted.id}`;
      return {
        ...s,
        workRequests,
        tasks: s.tasks.includes(taskId) ? s.tasks : [...s.tasks, taskId],
      };
    });
    setToast("Demo delivery reviewed. Project review task complete.");
  }
  function toggleTask(id: string) {
    setState((s) => ({
      ...s,
      tasks: s.tasks.includes(id)
        ? s.tasks.filter((t) => t !== id)
        : [...s.tasks, id],
    }));
  }
  function recordTokenSimulation(requestId: string) {
    setState(s => {
      const request = s.workRequests.find(r => r.id === requestId);
      const receipt = request && tokenPaymentSimulation(request, new Date().toISOString());
      if (!receipt || s.tokenPayments[receipt.key]) return s;
      return { ...s, tokenPayments: { ...s.tokenPayments, [receipt.key]: receipt } };
    });
  }
  async function reset() {
    if (docuscoutHosted) {
      await resetHostedDemo();
      return;
    }
    if (docuscoutEnabled) {
      setState((s) => ({
        ...s,
        tokenPayments: {},
        saved: [],
        activePropertyId: initial.activePropertyId,
      }));
      setToast("Browser selections reset. Server demo records are preserved.");
      return;
    }
    setState({ ...initial });
    setToast("Demo reset. Start a fresh walkthrough.");
  }
  return {
    state,
    syncServerRequest,
    recordTokenSimulation,
    serverLoading,
    serverError,
    refreshServerState,
    setState,
    toast,
    setToast,
    toggleSave,
    addOrder,
    toggleTask,
    reset,
    selectProperty,
    receiveDelivery,
    reviewPassport,
    addDeliveryTasks,
    startWorkRequest,
    saveQuote,
    acceptWorkQuote,
    simulateWorkDelivery,
    reviewSpecialistDelivery,
  };
}
export function DemoProvider({ children }: { children: ReactNode }) {
  const value = useDemoState();
  return (
    <Context.Provider value={value}>
      {children}
      <div className={`toast ${value.toast ? "visible" : ""}`} role="status">
        {value.toast}
      </div>
    </Context.Provider>
  );
}
export function useDemo() {
  const c = useContext(Context);
  if (!c) throw new Error("DemoProvider required");
  return c;
}
