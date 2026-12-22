import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { EmptyState, InlineNotice, SectionHeader, StatusBadge, TabBar } from "./shared";
import { formatDate, formatNaira, hasPermission, officeApi, printReportSection } from "./utils";

export default function HaulageManagement({ staff }) {
  const canWrite = hasPermission(staff, "office:haulage:write");
  const [tab, setTab] = useState("bookings");
  const [partners, setPartners] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [partnerForm, setPartnerForm] = useState({ companyName: "", rcNumber: "", contactName: "", phone: "", email: "", address: "" });
  const [truckForm, setTruckForm] = useState({ partnerId: "", truckType: "flatbed", capacityTonnes: "15", plateNumber: "", driverName: "", driverPhone: "" });
  const [bookingForm, setBookingForm] = useState({
    customerName: "", customerPhone: "", loadingPoint: "", offloadingPoint: "",
    distanceKm: "45", cargoType: "General Goods", weightTonnes: "10", truckType: "flatbed",
    insuranceStatus: "insured", fareNgn: "120000", partnerId: "", truckId: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pRes, tRes, bRes] = await Promise.all([
        axios.get(`${officeApi}/haulage/partners`),
        axios.get(`${officeApi}/haulage/trucks`),
        axios.get(`${officeApi}/haulage/bookings`),
      ]);
      setPartners(pRes.data.partners || []);
      setTrucks(tRes.data.trucks || []);
      setBookings(bRes.data.bookings || []);
    } catch (err) {
      setError(err.response?.data?.message || "Could not load haulage records.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const submitPartner = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/haulage/partners`, partnerForm);
      setPartnerForm({ companyName: "", rcNumber: "", contactName: "", phone: "", email: "", address: "" });
      setNotice("Haulage partner registered.");
      loadAll();
    } catch (err) {
      setError(err.response?.data?.message || "Could not register partner.");
    }
  };

  const submitTruck = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/haulage/trucks`, truckForm);
      setTruckForm({ partnerId: "", truckType: "flatbed", capacityTonnes: "15", plateNumber: "", driverName: "", driverPhone: "" });
      setNotice("Truck added for verification.");
      loadAll();
    } catch (err) {
      setError(err.response?.data?.message || "Could not add truck.");
    }
  };

  const submitBooking = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    try {
      await axios.post(`${officeApi}/haulage/bookings`, bookingForm);
      setBookingForm({
        customerName: "", customerPhone: "", loadingPoint: "", offloadingPoint: "",
        distanceKm: "45", cargoType: "General Goods", weightTonnes: "10", truckType: "flatbed",
        insuranceStatus: "insured", fareNgn: "120000", partnerId: "", truckId: "",
      });
      setNotice("Haulage load booking and Waybill generated.");
      loadAll();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create haulage booking.");
    }
  };

  const printWaybill = (b) => {
    printReportSection(
      `Waybill ${b.waybill_number}`,
      `
        <div class="box">
          <strong>Waybill Number:</strong> ${b.waybill_number}<br/>
          <strong>Status:</strong> ${b.status} · <strong>Insurance:</strong> ${b.insurance_status}<br/>
          <strong>Created:</strong> ${formatDate(b.created_at)}
        </div>
        <table>
          <tr><th>Consignor / Customer</th><td>${b.customer_name} (${b.customer_phone})</td></tr>
          <tr><th>Haulage Partner</th><td>${b.company_name || "Unassigned"}</td></tr>
          <tr><th>Truck / Plate / Driver</th><td>${b.truck_type} · ${b.plate_number || "Unassigned"} · ${b.driver_name || "N/A"}</td></tr>
          <tr><th>Loading Point</th><td>${b.loading_point}</td></tr>
          <tr><th>Offloading Point</th><td>${b.offloading_point}</td></tr>
          <tr><th>Cargo & Weight</th><td>${b.cargo_type} · ${b.weight_tonnes} tonnes · ${b.distance_km} km</td></tr>
          <tr><th>Agreed Fare (NGN)</th><td><strong>${formatNaira(b.fare_ngn)}</strong></td></tr>
        </table>
        <div class="box">
          <strong>Proof of Delivery Sign-off:</strong><br/><br/>
          Receiver Name: _______________________ &nbsp;&nbsp; Signature & Date: _______________________
        </div>
      `
    );
  };

  return (
    <div className="space-y-5">
      <SectionHeader
        loading={loading}
        onRefresh={loadAll}
        subtitle="Haulage partner & truck verification, load booking, route & cargo management, waybill generation, POD, and settlements."
        title="Haulage Management"
      />
      {error && <InlineNotice>{error}</InlineNotice>}
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}

      <TabBar
        active={tab}
        onChange={setTab}
        tabs={[
          { key: "bookings", label: `Load Bookings & Waybills (${bookings.length})` },
          { key: "partners", label: `Haulage Partners (${partners.length})` },
          { key: "trucks", label: `Truck Fleet (${trucks.length})` },
        ]}
      />

      {tab === "bookings" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitBooking}>
              <h3 className="font-semibold text-slate-900">Create Load Booking & Generate Waybill</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, customerName: e.target.value })} placeholder="Customer / Company *" required value={bookingForm.customerName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, customerPhone: e.target.value })} placeholder="Customer Phone *" required value={bookingForm.customerPhone} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, loadingPoint: e.target.value })} placeholder="Loading Point *" required value={bookingForm.loadingPoint} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, offloadingPoint: e.target.value })} placeholder="Offloading Point *" required value={bookingForm.offloadingPoint} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, cargoType: e.target.value })} placeholder="Cargo Type *" required value={bookingForm.cargoType} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, weightTonnes: e.target.value })} placeholder="Weight (Tonnes)" type="number" value={bookingForm.weightTonnes} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, fareNgn: e.target.value })} placeholder="Fare (NGN)" type="number" value={bookingForm.fareNgn} />
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setBookingForm({ ...bookingForm, truckId: e.target.value })} value={bookingForm.truckId}>
                  <option value="">Assign Truck (optional)</option>
                  {trucks.map((t) => <option key={t.id} value={t.id}>{t.plate_number} — {t.truck_type} ({t.capacity_tonnes}T)</option>)}
                </select>
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
                <Plus size={15} /> Create Booking & Waybill
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Waybill & Route</th>
                  <th className="px-4 py-3">Cargo & Truck</th>
                  <th className="px-4 py-3">Fare & Settlement</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr className="hover:bg-slate-50" key={b.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#800000]">{b.waybill_number}</p>
                      <p className="text-xs font-medium text-slate-900">{b.loading_point} → {b.offloading_point}</p>
                      <p className="text-xs text-slate-500">{b.customer_name} · {b.customer_phone}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium">{b.cargo_type} ({b.weight_tonnes}T)</p>
                      <p className="text-slate-500">{b.plate_number || "Unassigned"} · Ins: {b.insurance_status}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-slate-900">{formatNaira(b.fare_ngn)}</p>
                      <StatusBadge status={b.settlement_status} />
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={b.status} /></td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          className="flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-xs font-semibold hover:bg-slate-100"
                          onClick={() => printWaybill(b)}
                          type="button"
                        >
                          <FileText size={12} /> Waybill
                        </button>
                        {canWrite && b.status !== "delivered" && (
                          <button
                            className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                            onClick={async () => {
                              await axios.patch(`${officeApi}/haulage/bookings/${b.id}`, {
                                status: "delivered",
                                proofOfDelivery: { confirmedAt: new Date().toISOString(), verifiedBy: staff.name },
                              });
                              setNotice(`POD recorded for ${b.waybill_number}.`);
                              loadAll();
                            }}
                            type="button"
                          >
                            Record POD
                          </button>
                        )}
                        {canWrite && b.settlement_status !== "settled" && (
                          <button
                            className="rounded bg-indigo-700 px-2 py-1 text-xs font-semibold text-white hover:bg-indigo-800"
                            onClick={async () => {
                              await axios.patch(`${officeApi}/haulage/bookings/${b.id}`, { settlementStatus: "settled" });
                              setNotice(`Settlement marked paid for ${b.waybill_number}.`);
                              loadAll();
                            }}
                            type="button"
                          >
                            Settle
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && bookings.length === 0 && <div className="p-6"><EmptyState title="No haulage bookings yet" /></div>}
          </div>
        </div>
      )}

      {tab === "partners" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitPartner}>
              <h3 className="font-semibold text-slate-900">Register Haulage Partner / Company</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPartnerForm({ ...partnerForm, companyName: e.target.value })} placeholder="Company Name *" required value={partnerForm.companyName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPartnerForm({ ...partnerForm, rcNumber: e.target.value })} placeholder="CAC / RC Number" value={partnerForm.rcNumber} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPartnerForm({ ...partnerForm, contactName: e.target.value })} placeholder="Contact Person *" required value={partnerForm.contactName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPartnerForm({ ...partnerForm, phone: e.target.value })} placeholder="Phone *" required value={partnerForm.phone} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPartnerForm({ ...partnerForm, email: e.target.value })} placeholder="Email *" required type="email" value={partnerForm.email} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setPartnerForm({ ...partnerForm, address: e.target.value })} placeholder="Office / Yard Address" value={partnerForm.address} />
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
                <Plus size={15} /> Register Partner
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Fleet & Jobs</th>
                  <th className="px-4 py-3">Status</th>
                  {canWrite && <th className="px-4 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partners.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3"><p className="font-semibold">{p.company_name}</p><p className="text-xs text-slate-500">RC: {p.rc_number || "N/A"}</p></td>
                    <td className="px-4 py-3 text-xs">{p.contact_name}<br />{p.phone} · {p.email}</td>
                    <td className="px-4 py-3 text-xs">{p.trucks_count} trucks · {p.bookings_count} bookings</td>
                    <td className="px-4 py-3"><StatusBadge status={p.verification_status} /></td>
                    {canWrite && (
                      <td className="px-4 py-3 space-x-1.5">
                        <button className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white" onClick={async () => { await axios.patch(`${officeApi}/haulage/partners/${p.id}`, { verificationStatus: "approved" }); loadAll(); }} type="button">Approve</button>
                        <button className="rounded border border-red-300 px-2 py-1 text-xs font-semibold text-red-700" onClick={async () => { await axios.patch(`${officeApi}/haulage/partners/${p.id}`, { verificationStatus: "suspended" }); loadAll(); }} type="button">Suspend</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "trucks" && (
        <div className="space-y-5">
          {canWrite && (
            <form className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 space-y-3" onSubmit={submitTruck}>
              <h3 className="font-semibold text-slate-900">Register Truck for Verification</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setTruckForm({ ...truckForm, partnerId: e.target.value })} required value={truckForm.partnerId}>
                  <option value="">Select Haulage Partner *</option>
                  {partners.map((p) => <option key={p.id} value={p.id}>{p.company_name}</option>)}
                </select>
                <select className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" onChange={(e) => setTruckForm({ ...truckForm, truckType: e.target.value })} value={truckForm.truckType}>
                  <option value="flatbed">Flatbed</option>
                  <option value="box">Box Truck</option>
                  <option value="container">Container / 40ft</option>
                  <option value="tipper">Tipper</option>
                  <option value="tanker">Tanker</option>
                </select>
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setTruckForm({ ...truckForm, capacityTonnes: e.target.value })} placeholder="Capacity (Tonnes)" type="number" value={truckForm.capacityTonnes} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setTruckForm({ ...truckForm, plateNumber: e.target.value })} placeholder="Plate Number *" required value={truckForm.plateNumber} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setTruckForm({ ...truckForm, driverName: e.target.value })} placeholder="Driver Name" value={truckForm.driverName} />
                <input className="h-10 rounded-lg border border-slate-300 px-3 text-sm" onChange={(e) => setTruckForm({ ...truckForm, driverPhone: e.target.value })} placeholder="Driver Phone" value={truckForm.driverPhone} />
              </div>
              <button className="flex h-10 items-center gap-1.5 rounded-lg bg-[#800000] px-4 text-sm font-semibold text-white hover:bg-[#5c0009]" type="submit">
                <Plus size={15} /> Add Truck
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Plate & Truck</th>
                  <th className="px-4 py-3">Partner & Driver</th>
                  <th className="px-4 py-3">Verification</th>
                  {canWrite && <th className="px-4 py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trucks.map((t) => (
                  <tr key={t.id}>
                    <td className="px-4 py-3"><p className="font-bold">{t.plate_number}</p><p className="text-xs text-slate-500">{t.truck_type} · {t.capacity_tonnes} tonnes</p></td>
                    <td className="px-4 py-3 text-xs">{t.company_name}<br />{t.driver_name || "No driver"} {t.driver_phone || ""}</td>
                    <td className="px-4 py-3 space-x-1"><StatusBadge status={t.verification_status} /><StatusBadge status={t.online_status} /></td>
                    {canWrite && (
                      <td className="px-4 py-3 space-x-1.5">
                        <button className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white" onClick={async () => { await axios.patch(`${officeApi}/haulage/trucks/${t.id}`, { verificationStatus: "approved", onlineStatus: "online" }); loadAll(); }} type="button">Verify & Activate</button>
                        <button className="rounded border border-red-300 px-2 py-1 text-xs font-semibold text-red-700" onClick={async () => { await axios.patch(`${officeApi}/haulage/trucks/${t.id}`, { verificationStatus: "rejected", onlineStatus: "offline" }); loadAll(); }} type="button">Reject</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
