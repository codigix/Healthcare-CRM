"use client";

import Link from "next/link";
import { Activity, CheckCircle, ClipboardList, FlaskConical } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useDb } from "@/data/db";
import { fullName, patientOf } from "@/data/receptionActions";
import { useMounted } from "@/features/admin/ui";

const dayOf = (at: string | Date) => new Date(at).toLocaleDateString("en-CA");

export default function LaboratoryDashboard() {
    const db = useDb();
    const mounted = useMounted();
    if (!mounted) return <p className="text-gray-400">Loading...</p>;

    const orders = db.diagnosticOrders.filter((o) => o.status !== "Cancelled");
    const ready = orders.filter((o) => o.status === "Completed");
    const open = orders.filter((o) => o.status !== "Completed").sort((a, b) => String(a.orderedAt).localeCompare(String(b.orderedAt)));
    const urgent = open.filter((o) => ["STAT", "Emergency", "Urgent"].includes(String(o.priority))).length;
    const today = dayOf(new Date());
    const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; })
        .map((d) => ({ day: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }), tests: orders.filter((o) => o.orderedAt && dayOf(o.orderedAt) === dayOf(d)).length }));
    const cards = [
        { label: "Tests Ordered", value: orders.length, note: `${week[6].tests} today`, icon: FlaskConical, color: "text-purple-500" },
        { label: "Reports Generated", value: ready.length, note: `${ready.filter((o) => o.completedAt && dayOf(o.completedAt) === today).length} today`, icon: CheckCircle, color: "text-emerald-500" },
        { label: "Pending Reports", value: open.length, note: `${urgent} urgent`, icon: ClipboardList, color: "text-amber-500" },
        { label: "Laboratory / Radiology", value: `${orders.filter((o) => o.category === "Laboratory").length} / ${orders.filter((o) => o.category === "Radiology").length}`, note: "tests ordered", icon: Activity, color: "text-blue-500" },
    ];

    return (
        <div className="space-y-6" data-testid="lab-dashboard">
            <div className="my-3">
                <h1 className="text-3xl  mb-2">Laboratory Dashboard</h1>
                <p className="text-gray-400">Diagnostic screenings and test reports.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {cards.map(({ label, value, note, icon: Icon, color }) => (
                    <div key={label} className="card card-hover">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm mb-2">{label}</p>
                                <p className={`text-2xl ${color}`}>{value}</p>
                                <p className="text-gray-400 text-xs mt-2">{note}</p>
                            </div>
                            <Icon className={color} size={24} />
                        </div>
                    </div>
                ))}
            </div>
            <div className="card">
                <h2 className="text-lg font-semibold mb-4">Tests Ordered in the Last 7 Days</h2>
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={week}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="day" stroke="#6b7280" />
                        <YAxis stroke="#6b7280" allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="tests" fill="#8b5cf6" name="Tests" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <div className="card">
                <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-semibold">Oldest Pending Tests</h2>
                    <Link href="/diagnostics/orders/pending" className="text-sm underline">All {open.length} pending tests</Link>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead><tr className="border-b border-dark-tertiary">{["Request No.", "Sample ID", "Patient Name", "Test", "Ordering Doctor", "Priority", "Status"].map((h) => <th key={h} className="text-left py-3 px-4 text-gray-400 font-medium">{h}</th>)}</tr></thead>
                        <tbody>
                            {open.slice(0, 10).map((o) => (
                                <tr key={o.id} className="border-b border-dark-tertiary">
                                    <td className="py-3 px-4">{o.requestNo || "-"}</td><td className="py-3 px-4">{o.sampleId || "-"}</td><td className="py-3 px-4 font-semibold">{fullName(patientOf(db, o.patientId)) || "-"}</td>
                                    <td className="py-3 px-4">{o.testName}</td><td className="py-3 px-4">{db.staff.find((s) => s.id === o.doctorId)?.name || "-"}</td><td className="py-3 px-4">{o.priority || "Routine"}</td><td className="py-3 px-4">{o.status}</td>
                                </tr>
                            ))}
                            {!open.length && <tr><td colSpan={7} className="py-6 text-center text-gray-400">No test is pending.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
