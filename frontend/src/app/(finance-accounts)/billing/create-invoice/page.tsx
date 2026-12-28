"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { invoiceAPI, patientAPI } from "@/lib/api";
import { toast } from "@/lib/toast";

interface Item { id: number; service: string; quantity: number; unitPrice: number }

const TAX = 0.1;
/** Size of invoices.notes in the database. */
const MAX_NOTES = 191;
const money = (n: number) => `₹${n.toFixed(2)}`;

/** Shows only what the invoices table can keep: patient, amount, due date and notes (the items are written into the notes). */
export default function CreateInvoicePage() {
    const router = useRouter();
    const [patients, setPatients] = useState<{ id: string; name: string; phone?: string }[]>([]);
    const [form, setForm] = useState({ patientId: "", dueDate: "", reference: "", notes: "" });
    const [items, setItems] = useState<Item[]>([{ id: 1, service: "", quantity: 1, unitPrice: 0 }]);
    const [error, setError] = useState("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        patientAPI.list(1, 1000)
            .then((res) => setPatients(res.data.patients || []))
            .catch((err) => setError(err.response?.data?.error || "Failed to load the patients"));
    }, []);

    const change = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    const changeItem = (id: number, patch: Partial<Item>) =>
        setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));

    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const total = Math.round(subtotal * (1 + TAX) * 100) / 100;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        if (total <= 0) {
            setError("Enter the price of at least one item");
            return;
        }
        const notes = [
            form.reference && `Ref: ${form.reference}`,
            ...items.map((item) => `${item.service} x${item.quantity} @ ${item.unitPrice}`),
            form.notes,
        ].filter(Boolean).join("; ");
        if (notes.length > MAX_NOTES) {
            setError(`Items, reference and notes together are ${notes.length} characters; at most ${MAX_NOTES} can be saved. Please shorten them.`);
            return;
        }
        setSaving(true);
        try {
            await invoiceAPI.create({ patientId: form.patientId, amount: total, status: "pending", dueDate: form.dueDate, notes });
            toast.success("Invoice created");
            router.push("/invoices");
        } catch (err: any) {
            setError(err.response?.data?.error || "Failed to create the invoice");
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center my-3">
                <div>
                    <h1 className="text-3xl mb-2">Create Invoice</h1>
                    <p className="text-gray-400">Create a new invoice for a patient</p>
                </div>
                <Link href="/invoices" className="btn-secondary">Cancel</Link>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="card grid grid-cols-1 md:grid-cols-3 gap-4">
                    <label className="block">
                        <span className="block font-medium mb-2">Patient *</span>
                        <select name="patientId" value={form.patientId} onChange={change} className="input-field w-full" required>
                            <option value="">Select patient</option>
                            {patients.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}{p.phone ? ` - ${p.phone}` : ""}</option>
                            ))}
                        </select>
                    </label>
                    <label className="block">
                        <span className="block font-medium mb-2">Due Date</span>
                        <input type="date" name="dueDate" value={form.dueDate} onChange={change} className="input-field w-full" />
                    </label>
                    <label className="block">
                        <span className="block font-medium mb-2">Reference / PO Number</span>
                        <input type="text" name="reference" value={form.reference} onChange={change} className="input-field w-full" />
                    </label>
                </div>

                <div className="card space-y-4">
                    <h2 className="text-xl font-semibold">Items & Services</h2>
                    {items.map((item) => (
                        <div key={item.id} className="grid grid-cols-1 md:grid-cols-[1fr_120px_160px_120px_40px] gap-4 items-end">
                            <label className="block">
                                <span className="block font-medium mb-2">Service or item *</span>
                                <input type="text" value={item.service} onChange={(e) => changeItem(item.id, { service: e.target.value })} className="input-field w-full" required />
                            </label>
                            <label className="block">
                                <span className="block font-medium mb-2">Quantity</span>
                                <input type="number" min="1" value={item.quantity} onChange={(e) => changeItem(item.id, { quantity: parseFloat(e.target.value) || 0 })} className="input-field w-full" />
                            </label>
                            <label className="block">
                                <span className="block font-medium mb-2">Unit Price</span>
                                <input type="number" min="0" step="0.01" value={item.unitPrice} onChange={(e) => changeItem(item.id, { unitPrice: parseFloat(e.target.value) || 0 })} className="input-field w-full" />
                            </label>
                            <div className="pb-2 font-medium">{money(item.quantity * item.unitPrice)}</div>
                            {items.length > 1 && (
                                <button type="button" aria-label="Remove item" onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))} className="pb-3 text-red-400">
                                    <Trash2 size={16} />
                                </button>
                            )}
                        </div>
                    ))}
                    <button type="button" onClick={() => setItems((prev) => [...prev, { id: Date.now(), service: "", quantity: 1, unitPrice: 0 }])}
                        className="btn-secondary flex items-center gap-2">
                        <Plus size={20} /> Add Item
                    </button>
                    <div className="pt-4 border-t border-dark-tertiary text-right space-y-1">
                        <div className="text-gray-400">Subtotal: {money(subtotal)}</div>
                        <div className="text-gray-400">Tax (10%): {money(total - subtotal)}</div>
                        <div className="text-lg">Total: <span className="text-emerald-500">{money(total)}</span></div>
                    </div>
                </div>

                <label className="card block">
                    <span className="block font-medium mb-2">Notes</span>
                    <textarea name="notes" value={form.notes} onChange={change} rows={3} className="input-field w-full" />
                </label>

                {error && <p role="alert" className="p-3 bg-red-500/10 border border-red-500/20 rounded text-red-400 text-sm">{error}</p>}
                <button type="submit" disabled={saving} className="btn-primary">{saving ? "Saving..." : "Create Invoice"}</button>
            </form>
        </div>
    );
}
