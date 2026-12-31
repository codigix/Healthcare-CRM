"use client";

import { WaitWhile } from "@/components/Waiting";
import { Suspense, useEffect, useState } from "react";

import { ArrowLeft, Truck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ambulanceAPI } from "@/lib/api";

function EditAmbulanceContent() {
    const router = useRouter();
    const ambulanceId = useSearchParams().get("id");
    const [loading, setLoading] = useState(false);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState("");

    const [formData, setFormData] = useState({
        name: "",
        registrationNumber: "",
        driverName: "",
        driverPhone: "",
        status: "available",
        location: "",
    });

    useEffect(() => {
        if (!ambulanceId) {
            setError("No ambulance was chosen");
            return;
        }
        ambulanceAPI.get(ambulanceId)
            .then(({ data }) => {
                setFormData({
                    name: data.name || "",
                    registrationNumber: data.registrationNumber || "",
                    driverName: data.driverName || "",
                    driverPhone: data.driverPhone || "",
                    status: data.status || "available",
                    location: data.location || "",
                });
                setReady(true);
            })
            .catch((err) => setError(err.response?.data?.error || "Failed to fetch ambulance details"));
    }, [ambulanceId]);

    const handleChange = (
        e: React.ChangeEvent<
            HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
        >
    ) => {
        const { name, value, type } = e.target;
        if (type === "number") {
            setFormData((prev) => ({ ...prev, [name]: parseInt(value) || 0 }));
        } else {
            setFormData((prev) => ({ ...prev, [name]: value }));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            await ambulanceAPI.update(ambulanceId!, formData);
            router.push(`/ambulance/details?id=${ambulanceId}`);
        } catch (err: any) {
            setError(err.response?.data?.error || "Failed to update ambulance");
        } finally {
            setLoading(false);
        }
    };

    return (
        <WaitWhile when={!ready && !error}>
            <div className="space-y-6">
                <div className="flex items-center gap-4">
                    <Link
                        href="/ambulance/list"
                        className="p-2 hover:bg-dark-tertiary rounded transition-colors"
                    >
                        <ArrowLeft size={24} />
                    </Link>
                    <div>
                        <h1 className="text-3xl  mb-2">Edit Ambulance</h1>
                        <p className="text-gray-400">
                            Update the details of this ambulance.
                        </p>
                    </div>
                </div>

                <div className="card">
                    <form onSubmit={handleSubmit}>
                        {error && (
                            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded text-red-400 text-sm">
                                {error}
                            </div>
                        )}

                        <div className="space-y-6">
                            <div>
                                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                                    <Truck size={20} className="text-blue-500" />
                                    Ambulance Information
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-mdfont-medium text-gray-300 mb-2">
                                            Ambulance Name *
                                        </label>
                                        <input
                                            type="text"
                                            name="name"
                                            value={formData.name}
                                            onChange={handleChange}
                                            className="input-field w-full"
                                            placeholder="e.g., Ambulance 1"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-mdfont-medium text-gray-300 mb-2">
                                            Registration Number *
                                        </label>
                                        <input
                                            type="text"
                                            name="registrationNumber"
                                            value={formData.registrationNumber}
                                            onChange={handleChange}
                                            className="input-field w-full"
                                            placeholder="e.g., AMB-001"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-mdfont-medium text-gray-300 mb-2">
                                            Status *
                                        </label>
                                        <select
                                            name="status"
                                            value={formData.status}
                                            onChange={handleChange}
                                            className="input-field w-full"
                                            required
                                        >
                                            <option value="available">Available</option>
                                            <option value="dispatched">Dispatched</option>
                                            <option value="maintenance">Maintenance</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-mdfont-medium text-gray-300 mb-2">
                                            Location
                                        </label>
                                        <input
                                            type="text"
                                            name="location"
                                            value={formData.location}
                                            onChange={handleChange}
                                            className="input-field w-full"
                                            placeholder="e.g., Main Hospital"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="text-lg font-semibold mb-4">
                                    Driver Information
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-mdfont-medium text-gray-300 mb-2">
                                            Driver Name *
                                        </label>
                                        <input
                                            type="text"
                                            name="driverName"
                                            value={formData.driverName}
                                            onChange={handleChange}
                                            className="input-field w-full"
                                            placeholder="Driver name"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-mdfont-medium text-gray-300 mb-2">
                                            Driver Phone *
                                        </label>
                                        <input
                                            type="tel"
                                            name="driverPhone"
                                            value={formData.driverPhone}
                                            onChange={handleChange}
                                            className="input-field w-full"
                                            placeholder="Phone number"
                                            required
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 mt-8">
                            <button type="submit" disabled={loading || !ready} className="btn-primary">
                                {loading ? "Saving..." : "Save Changes"}
                            </button>
                            <Link href="/ambulance/list">
                                <button type="button" className="btn-secondary">
                                    Cancel
                                </button>
                            </Link>
                        </div>
                    </form>
                </div>
            </div>
        </WaitWhile>
    );
}

export default function EditAmbulancePage() {
    return (
        <Suspense fallback={null}>
            <EditAmbulanceContent />
        </Suspense>
    );
}
