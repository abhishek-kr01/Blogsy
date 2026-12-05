"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Dialog } from "@/components/ui/overlays";
import { accountRequest, authError } from "@/lib/auth-request";

type Order = { orderVersion: number; items: { id: string; title: string }[] };
function OrderForm({ id }: { id: string }) {
  const path = "/admin/series/" + id + "/order";
  const [order, setOrder] = useState<Order>();
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void accountRequest<Order>(path, "GET").then(
      (value) => {
        if (active) setOrder(value);
      },
      (cause) => {
        if (active) setError(authError(cause));
      },
    );
    return () => {
      active = false;
    };
  }, [path]);
  function move(index: number, direction: number) {
    if (!order) return;
    const items = [...order.items];
    const target = index + direction;
    if (!items[target]) return;
    [items[index], items[target]] = [items[target]!, items[index]!];
    setOrder({ ...order, items });
    setChanged(true);
    setMessage(
      items[target]!.title + " moved to position " + (target + 1) + ".",
    );
  }
  async function save() {
    if (!order || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await accountRequest<{ orderVersion: number }>(
        path,
        "PUT",
        {
          expectedOrderVersion: order.orderVersion,
          articleIds: order.items.map((item) => item.id),
        },
      );
      setOrder({ ...order, orderVersion: result.orderVersion });
      setChanged(false);
      setMessage("Series order saved.");
    } catch (cause) {
      setError(authError(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-3">
      {error && <Alert title={error} tone="error" announce />}
      {!order && !error && <p role="status">Loading series order…</p>}
      {order?.items.length === 0 && (
        <p>No published articles in this series.</p>
      )}
      {!!order?.items.length && (
        <>
          <ol className="grid gap-2 list-decimal ps-5">
            {order.items.map((item, index) => (
              <li key={item.id}>
                <span>{item.title}</span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={busy || index === 0}
                    aria-label={"Move " + item.title + " up"}
                    onClick={() => move(index, -1)}
                  >
                    Move up
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy || index === order.items.length - 1}
                    aria-label={"Move " + item.title + " down"}
                    onClick={() => move(index, 1)}
                  >
                    Move down
                  </Button>
                </div>
              </li>
            ))}
          </ol>
          <Button disabled={!changed || busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save order"}
          </Button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
export function SeriesOrder({ id, name }: { id: string; name: string }) {
  return (
    <Dialog
      trigger="Reorder articles"
      title={"Reorder " + name}
      description="Move published articles up or down, then save the live reading order."
      lazy
    >
      <OrderForm id={id} />
    </Dialog>
  );
}
