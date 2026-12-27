import React, { useState, useEffect } from "react";
import {
  Phone,
  MessageSquare,
  Calendar,
  Bell,
  BarChart3,
  Settings,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Send,
  Sparkles,
  Building2,
  LogIn,
  DollarSign,
  ShieldCheck,
  Mic,
  UserCheck,
} from "lucide-react";

const SEED_CLINICS = [
  {
    id: 1,
    slug: "dr-sayed",
    doctor_name: "Dr. Sayed El-Menshawy",
    specialty: "Internal Medicine & Cardiology",
    clinic_name: "Dr. Sayed Specialist Clinic",
    address: "Maadi, Al-Nasr St., Doctors Tower, 4th Floor",
    consultation_fee: 500,
    follow_up_fee: 200,
    working_hours: "Sat - Thu: 4:00 PM - 10:00 PM",
    whatsapp_number: "+20 100 555 0199",
    voice_number: "+20 2 2555 0100",
    secretary_name: "Clinic Assistant",
    secretary_tone: "Warm, clear, and professional",
    auto_reply_enabled: true,
    voice_ai_enabled: true,
    plan: "Pro",
  },
  {
    id: 2,
    slug: "dr-mona",
    doctor_name: "Dr. Mona Abdelrahman",
    specialty: "Pediatrics & Neonatology",
    clinic_name: "Little Care Center — Dr. Mona",
    address: "Nasr City, Abbas El-Akkad St., Bldg 18",
    consultation_fee: 400,
    follow_up_fee: 150,
    working_hours: "Daily except Fri: 1:00 PM - 7:00 PM",
    whatsapp_number: "+20 122 444 0821",
    voice_number: "+20 2 2444 0821",
    secretary_name: "Nour",
    secretary_tone: "Calm and reassuring for parents",
    auto_reply_enabled: true,
    voice_ai_enabled: true,
    plan: "Pro",
  },
];

const TODAY = new Date().toISOString().slice(0, 10);

const SEED_APPOINTMENTS = [
  {
    id: 101,
    clinic_id: 1,
    patient_name: "Ahmed Mohamed Ali",
    patient_phone: "01012345678",
    appointment_date: TODAY,
    appointment_time: "4:30 PM",
    visit_type: "New Visit",
    complaint_summary: "Mild palpitations on exertion & blood pressure check",
    channel: "whatsapp",
    status: "confirmed",
    urgency: "normal",
  },
  {
    id: 102,
    clinic_id: 1,
    patient_name: "Fatma Hassan",
    patient_phone: "01198765432",
    appointment_date: TODAY,
    appointment_time: "5:00 PM",
    visit_type: "Urgent",
    complaint_summary: "Dizziness and shortness of breath since morning — escalated",
    channel: "voice",
    status: "confirmed",
    urgency: "urgent",
  },
  {
    id: 103,
    clinic_id: 1,
    patient_name: "Mahmoud Ibrahim",
    patient_phone: "01233445566",
    appointment_date: TODAY,
    appointment_time: "6:00 PM",
    visit_type: "Follow-up",
    complaint_summary: "Reviewing HbA1c diabetes lab results",
    channel: "whatsapp",
    status: "pending",
    urgency: "normal",
  },
  {
    id: 201,
    clinic_id: 2,
    patient_name: "Youssef (Mother: Reem)",
    patient_phone: "01099887766",
    appointment_date: TODAY,
    appointment_time: "2:00 PM",
    visit_type: "New Visit",
    complaint_summary: "Mild fever and cough",
    channel: "whatsapp",
    status: "confirmed",
    urgency: "normal",
  },
];

const SEED_ALERTS = [
  {
    id: 1,
    clinic_id: 1,
    title: "Urgent case escalated",
    body: "Fatma Hassan (Voice Call) reported dizziness and shortness of breath — prioritized for 5:00 PM today.",
    severity: "urgent",
    channel: "voice",
    is_read: false,
    created_at: "8 mins ago",
  },
  {
    id: 2,
    clinic_id: 1,
    title: "New WhatsApp booking",
    body: "Ahmed Mohamed Ali booked a New Visit for 4:30 PM today.",
    severity: "info",
    channel: "whatsapp",
    is_read: false,
    created_at: "25 mins ago",
  },
  {
    id: 3,
    clinic_id: 2,
    title: "New WhatsApp booking",
    body: "Youssef booked a visit for 2:00 PM today.",
    severity: "info",
    channel: "whatsapp",
    is_read: false,
    created_at: "1 hour ago",
  },
];

export default function App() {
  const [clinics, setClinics] = useState(SEED_CLINICS);
  const [activeClinicId, setActiveClinicId] = useState(1);
  const [appointments, setAppointments] = useState(SEED_APPOINTMENTS);
  const [alerts, setAlerts] = useState(SEED_ALERTS);
  const [activeTab, setActiveTab] = useState("overview");
  const [doctorUser, setDoctorUser] = useState(null);

  // Simulator state
  const [simChannel, setSimChannel] = useState("whatsapp");
  const [simPatient, setSimPatient] = useState("Omar Tarek");
  const [simPhone, setSimPhone] = useState("01044556677");
  const [simMessage, setSimMessage] = useState("");
  const [chatLog, setChatLog] = useState([
    {
      role: "ai",
      channel: "whatsapp",
      text: "Hello! I'm Clinic Assistant, Dr. Sayed's AI secretary. I can answer clinic questions, book appointments, and alert the doctor immediately for urgent symptoms. Try sending a message below!",
    },
  ]);

  // Channel Connection state (WhatsApp & Voice Phone)
  const [waNumberInput, setWaNumberInput] = useState("+20 100 555 0199");
  const [waStatus, setWaStatus] = useState("waiting_qr"); // "disconnected" | "waiting_qr" | "connected" | "loading"
  const [waQrDataUrl, setWaQrDataUrl] = useState(null);
  const [waError, setWaError] = useState("");
  const [voiceNumberInput, setVoiceNumberInput] = useState("+20 2 2555 0100");
  const [forwardingMode, setForwardingMode] = useState("after_hours");
  const [voiceStatus, setVoiceStatus] = useState("connected"); // "disconnected" | "connected"
  const [copiedForward, setCopiedForward] = useState(false);

  const clinic = clinics.find((c) => c.id === activeClinicId) || clinics[0];
  const clinicAppointments = appointments.filter((a) => a.clinic_id === clinic.id);
  const clinicAlerts = alerts.filter((a) => a.clinic_id === clinic.id);
  const unreadAlerts = clinicAlerts.filter((a) => !a.is_read).length;
  const urgentCount = clinicAppointments.filter((a) => a.urgency === "urgent").length;
  const whatsappCount = clinicAppointments.filter((a) => a.channel === "whatsapp").length;
  const voiceCount = clinicAppointments.filter((a) => a.channel === "voice").length;
  const estimatedRevenue = clinicAppointments.length * clinic.consultation_fee;

  const fetchRealWhatsAppQR = async (silent = false) => {
    if (!silent) {
      setWaStatus("loading");
      setWaError("");
    }
    try {
      const email = doctorUser?.email || `${clinic.slug}@clinicalsteps.com`;
      const resp = await fetch(`/api/whatsapp/qr?email=${encodeURIComponent(email)}`);
      const data = await resp.json();
      if (data.ok && data.qrDataUrl) {
        setWaQrDataUrl(data.qrDataUrl);
        setWaStatus("waiting_qr");
      } else if (data.ok && data.status === "connected") {
        setWaQrDataUrl(null);
        setWaStatus("connected");
      } else if (!silent) {
        setWaQrDataUrl(null);
        setWaStatus("disconnected");
        setWaError(data.message || "WhatsApp worker is not running yet.");
      }
    } catch {
      if (!silent) {
        setWaStatus("disconnected");
        setWaError("Could not reach /api/whatsapp/qr.");
      }
    }
  };

  useEffect(() => {
    fetchRealWhatsAppQR(true);
    const id = setInterval(() => {
      if (waStatus === "waiting_qr") fetchRealWhatsAppQR(true);
    }, 3000);
    return () => clearInterval(id);
  }, [clinic.slug, waStatus]);

  useEffect(() => {
    // Handle Google OAuth return hash from clinicalsteps.com
    const hash = window.location.hash || "";
    if (hash.includes("google_access_token=")) {
      const token = hash.split("google_access_token=")[1].split("&")[0];
      fetch("/api/auth/google-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_token: token }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.ok && data.doctor) {
            setDoctorUser(data.doctor);
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleSimulateSend = (e) => {
    e.preventDefault();
    const text = simMessage.trim();
    if (!text) return;

    const lower = text.toLowerCase();
    const isUrgent =
      lower.includes("urgent") ||
      lower.includes("emergency") ||
      lower.includes("chest") ||
      lower.includes("breath") ||
      lower.includes("severe") ||
      lower.includes("dizzy") ||
      lower.includes("bleeding");
    const isBooking =
      lower.includes("book") ||
      lower.includes("appointment") ||
      lower.includes("schedule") ||
      lower.includes("visit") ||
      lower.includes("today") ||
      lower.includes("tomorrow");
    const isPrice = lower.includes("price") || lower.includes("fee") || lower.includes("cost");
    const isAddress = lower.includes("address") || lower.includes("where") || lower.includes("location");

    let reply = "";
    if (isUrgent) {
      reply = `Hi ${simPatient}, this is ${clinic.secretary_name}, ${clinic.doctor_name}'s AI secretary. Because these symptoms sound urgent, I have alerted the doctor immediately and prioritized an emergency slot for you today at 5:30 PM. If symptoms worsen, please go to the nearest ER right away.`;
      const newAppt = {
        id: Date.now(),
        clinic_id: clinic.id,
        patient_name: simPatient,
        patient_phone: simPhone,
        appointment_date: TODAY,
        appointment_time: "5:30 PM",
        visit_type: "Urgent",
        complaint_summary: text.slice(0, 90),
        channel: simChannel,
        status: "confirmed",
        urgency: "urgent",
      };
      setAppointments((prev) => [newAppt, ...prev]);
      setAlerts((prev) => [
        {
          id: Date.now() + 1,
          clinic_id: clinic.id,
          title: `Urgent alert via ${simChannel === "voice" ? "Voice Call" : "WhatsApp"}`,
          body: `${simPatient}: "${text.slice(0, 100)}" — auto-prioritized for 5:30 PM.`,
          severity: "urgent",
          channel: simChannel,
          is_read: false,
          created_at: "Just now",
        },
        ...prev,
      ]);
    } else if (isBooking) {
      reply = `Confirmed! I've booked your appointment with ${clinic.doctor_name} today at 6:30 PM. Consultation fee is ${clinic.consultation_fee} EGP. Location: ${clinic.address}. You'll receive a reminder 1 hour before your visit.`;
      const newAppt = {
        id: Date.now(),
        clinic_id: clinic.id,
        patient_name: simPatient,
        patient_phone: simPhone,
        appointment_date: TODAY,
        appointment_time: "6:30 PM",
        visit_type: "New Visit",
        complaint_summary: text.slice(0, 90),
        channel: simChannel,
        status: "confirmed",
        urgency: "normal",
      };
      setAppointments((prev) => [newAppt, ...prev]);
      setAlerts((prev) => [
        {
          id: Date.now() + 1,
          clinic_id: clinic.id,
          title: `New booking via ${simChannel === "voice" ? "Voice Call" : "WhatsApp"}`,
          body: `${simPatient} booked a New Visit for 6:30 PM today.`,
          severity: "info",
          channel: simChannel,
          is_read: false,
          created_at: "Just now",
        },
        ...prev,
      ]);
    } else if (isPrice) {
      reply = `The consultation fee for ${clinic.doctor_name} (${clinic.specialty}) is ${clinic.consultation_fee} EGP, and follow-up visits are ${clinic.follow_up_fee} EGP. Would you like me to book a slot?`;
    } else if (isAddress) {
      reply = `${clinic.clinic_name} is located at: ${clinic.address}. Working hours: ${clinic.working_hours}. Would you like to schedule a visit?`;
    } else {
      reply = `Hi ${simPatient}! I'm ${clinic.secretary_name} at ${clinic.clinic_name}. I can book an appointment, share our fees (${clinic.consultation_fee} EGP), send our address, or escalate urgent concerns directly to ${clinic.doctor_name}. How can I help?`;
    }

    setChatLog((prev) => [
      ...prev,
      { role: "patient", channel: simChannel, text },
      { role: "ai", channel: simChannel, text: reply },
    ]);
    setSimMessage("");
  };

  const markAlertRead = (id) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, is_read: true } : a)));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-bold shadow-lg shadow-emerald-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-base tracking-tight">ClinicDesk AI</h1>
              <p className="text-xs text-slate-500">WhatsApp & Voice Secretary SaaS • clinicalsteps.com</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Multi-Tenant Clinic Switcher */}
            <div className="hidden md:flex items-center gap-2 bg-slate-100 border border-slate-300 rounded-xl px-3 py-1.5">
              <Building2 className="w-4 h-4 text-emerald-600" />
              <select
                value={activeClinicId}
                onChange={(e) => setActiveClinicId(Number(e.target.value))}
                className="bg-transparent text-sm font-medium focus:outline-none cursor-pointer"
              >
                {clinics.map((c) => (
                  <option key={c.id} value={c.id} className="bg-white shadow-sm">
                    {c.doctor_name} ({c.specialty})
                  </option>
                ))}
              </select>
            </div>

            {doctorUser ? (
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-1.5 text-sm">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-800 font-medium">{doctorUser.name}</span>
              </div>
            ) : (
              <a
                href="/api/auth/google/start"
                className="inline-flex items-center gap-2 bg-white text-slate-900 hover:bg-slate-100 transition px-3.5 py-1.5 rounded-xl text-sm font-semibold shadow"
              >
                <LogIn className="w-4 h-4" />
                Sign in with Google
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Hero Banner */}
        <section className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-emerald-50/40 to-cyan-50/50 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              Active AI Secretary: {clinic.secretary_name} (WhatsApp + Voice)
            </div>
            <h2 className="text-2xl font-bold">{clinic.clinic_name}</h2>
            <p className="text-sm text-slate-500 mt-1">
              {clinic.doctor_name} • {clinic.specialty} • {clinic.working_hours}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab("connect")}
              className="inline-flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 py-2.5 rounded-xl text-sm transition cursor-pointer"
            >
              <Phone className="w-4 h-4" />
              Connect WhatsApp & Phone
            </button>
            <button
              onClick={() => setActiveTab("simulator")}
              className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 font-medium px-4 py-2.5 rounded-xl text-sm transition cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              Test Live AI Secretary
            </button>
            <button
              onClick={() => setActiveTab("report")}
              className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 font-medium px-4 py-2.5 rounded-xl text-sm transition cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              Daily Doctor Report
            </button>
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-500 text-xs">
              <span>Today's Bookings</span>
              <Calendar className="w-4 h-4 text-cyan-600" />
            </div>
            <div className="text-2xl font-bold mt-2">{clinicAppointments.length}</div>
            <div className="text-xs text-slate-500 mt-1">Synced live</div>
          </div>
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-500 text-xs">
              <span>WhatsApp Bookings</span>
              <MessageSquare className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold mt-2">{whatsappCount}</div>
            <div className="text-xs text-emerald-600 mt-1">Auto-replied 24/7</div>
          </div>
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-500 text-xs">
              <span>Voice AI Bookings</span>
              <Phone className="w-4 h-4 text-violet-600" />
            </div>
            <div className="text-2xl font-bold mt-2">{voiceCount}</div>
            <div className="text-xs text-violet-600 mt-1">Clinic AI Voice Line</div>
          </div>
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-500 text-xs">
              <span>Urgent Escalations</span>
              <AlertTriangle className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl font-bold mt-2 text-rose-600">{urgentCount}</div>
            <div className="text-xs text-slate-500 mt-1">{unreadAlerts} unread alerts</div>
          </div>
          <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-slate-500 text-xs">
              <span>Est. Revenue</span>
              <DollarSign className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold mt-2">{estimatedRevenue.toLocaleString()} EGP</div>
            <div className="text-xs text-amber-600 mt-1">~{(clinicAppointments.length * 0.25).toFixed(1)}h saved today</div>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            { id: "overview", label: "Schedule & Appointments", icon: Calendar },
            { id: "connect", label: "Connect WhatsApp & Phone", icon: Phone },
            { id: "simulator", label: "Live AI Secretary", icon: MessageSquare },
            { id: "alerts", label: `Alerts & Sync (${unreadAlerts})`, icon: Bell },
            { id: "report", label: "Daily Report", icon: BarChart3 },
            { id: "settings", label: "Clinic Settings", icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? "bg-emerald-500 text-slate-950"
                    : "bg-white shadow-sm text-slate-700 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === "overview" && (
          <section className="bg-white shadow-sm border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold">Today's Patient Schedule</h3>
              <span className="text-xs text-slate-500">{TODAY}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-100/80 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Channel</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Summary</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {clinicAppointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-medium whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-cyan-600" />
                          {appt.appointment_time}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{appt.patient_name}</div>
                        <div className="text-xs text-slate-500">{appt.patient_phone}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${
                            appt.channel === "voice"
                              ? "bg-violet-500/15 text-violet-700"
                              : "bg-emerald-500/15 text-emerald-700"
                          }`}
                        >
                          {appt.channel === "voice" ? <Phone className="w-3 h-3" /> : <MessageSquare className="w-3 h-3" />}
                          {appt.channel === "voice" ? "Voice" : "WhatsApp"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            appt.urgency === "urgent"
                              ? "bg-rose-500/20 text-rose-700"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {appt.visit_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 max-w-xs truncate">{appt.complaint_summary}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {appt.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === "connect" && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* WhatsApp Connection Card */}
            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                    <MessageSquare className="w-5 h-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg">1. Connect WhatsApp</h3>
                    <p className="text-xs text-slate-500">Let {clinic.secretary_name} reply to patients & book slots 24/7</p>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    waStatus === "connected"
                      ? "bg-emerald-500/20 text-emerald-700"
                      : waStatus === "waiting_qr"
                      ? "bg-amber-500/20 text-amber-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {waStatus === "connected" ? "Connected" : waStatus === "waiting_qr" ? "Ready to Scan QR" : "Not Connected"}
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-500 font-medium">Doctor's Clinic WhatsApp Number</label>
                <input
                  value={waNumberInput}
                  onChange={(e) => setWaNumberInput(e.target.value)}
                  placeholder="+20 100 555 0199"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-700">How Dr. Sayed connects in 30 seconds:</p>
                <ol className="text-xs text-slate-500 space-y-1.5 list-decimal list-inside">
                  <li>Open WhatsApp on your clinic phone</li>
                  <li>Go to <span className="text-slate-800 font-medium">Settings → Linked Devices → Link a Device</span></li>
                  <li>Scan the QR code below</li>
                </ol>

                <div className="mt-3 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
                  {waStatus === "connected" ? (
                    <div className="space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                      <p className="text-sm font-semibold text-emerald-700">WhatsApp is Live & Syncing!</p>
                      <p className="text-xs text-slate-500">Number: {waNumberInput}</p>
                    </div>
                  ) : waQrDataUrl ? (
                    <div className="space-y-2">
                      <img src={waQrDataUrl} alt="Real WhatsApp QR Code" className="w-48 h-48 mx-auto rounded-xl bg-white p-2" />
                      <p className="text-xs text-emerald-700 font-medium">Real QR Code — Scan from Linked Devices</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-slate-700 font-medium">
                        {waStatus === "loading" ? "Generating real WhatsApp QR code..." : "Click below to generate a live WhatsApp QR code"}
                      </p>
                      {waError && <p className="text-[11px] text-amber-700">{waError}</p>}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={fetchRealWhatsAppQR}
                  disabled={waStatus === "loading"}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
                >
                  {waStatus === "loading" ? "Connecting..." : "Generate Real WhatsApp QR"}
                </button>
              </div>
            </div>

            {/* Voice / Call Number Connection Card */}
            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center">
                    <Phone className="w-5 h-5 text-violet-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg">2. Connect Voice Call Number</h3>
                    <p className="text-xs text-slate-500">Clinic Voice AI answers missed & incoming clinic calls</p>
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    voiceStatus === "connected"
                      ? "bg-violet-500/20 text-violet-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {voiceStatus === "connected" ? "Active" : "Paused"}
                </span>
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-500 font-medium">Clinic Phone / Landline Number</label>
                <input
                  value={voiceNumberInput}
                  onChange={(e) => setVoiceNumberInput(e.target.value)}
                  placeholder="+20 2 2555 0100"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-violet-500"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs text-slate-500 font-medium">When should {clinic.secretary_name} answer calls?</label>
                <select
                  value={forwardingMode}
                  onChange={(e) => setForwardingMode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-violet-500"
                >
                  <option value="always">Always (24/7 AI Receptionist)</option>
                  <option value="busy">When clinic line is busy or unanswered</option>
                  <option value="after_hours">After working hours only</option>
                </select>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-700">Call Forwarding Code (1-step setup):</p>
                <p className="text-xs text-slate-500">
                  Dial this code from your clinic phone to forward calls to your AI Voice Secretary:
                </p>
                <div className="flex items-center justify-between bg-white shadow-sm border border-slate-300 rounded-lg px-3 py-2">
                  <code className="text-sm text-violet-700 font-mono">
                    {forwardingMode === "always" ? "*21*0225550199#" : "*67*0225550199#"}
                  </code>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(forwardingMode === "always" ? "*21*0225550199#" : "*67*0225550199#");
                      setCopiedForward(true);
                      setTimeout(() => setCopiedForward(false), 1800);
                    }}
                    className="text-xs bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-md text-slate-800 cursor-pointer"
                  >
                    {copiedForward ? "Copied!" : "Copy"}
                  </button>
                </div>
              </div>

              <button
                onClick={() => setVoiceStatus(voiceStatus === "connected" ? "disconnected" : "connected")}
                className="w-full bg-violet-500 hover:bg-violet-400 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
              >
                {voiceStatus === "connected" ? "Save & Keep Voice AI Active" : "Activate Voice AI Secretary"}
              </button>
            </div>
          </section>
        )}

        {activeTab === "simulator" && (
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white shadow-sm border border-slate-200 rounded-2xl flex flex-col h-[500px]">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {simChannel === "voice" ? (
                    <Mic className="w-4 h-4 text-violet-600" />
                  ) : (
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                  )}
                  <h3 className="font-semibold">
                    Live Demo — {clinic.secretary_name} ({simChannel === "voice" ? "Voice Call Mode" : "WhatsApp Mode"})
                  </h3>
                </div>
                <div className="flex gap-1 bg-slate-50 p-1 rounded-lg border border-slate-200">
                  <button
                    onClick={() => setSimChannel("whatsapp")}
                    className={`px-3 py-1 text-xs rounded-md font-medium cursor-pointer ${
                      simChannel === "whatsapp" ? "bg-emerald-500 text-slate-950" : "text-slate-500"
                    }`}
                  >
                    WhatsApp
                  </button>
                  <button
                    onClick={() => setSimChannel("voice")}
                    className={`px-3 py-1 text-xs rounded-md font-medium cursor-pointer ${
                      simChannel === "voice" ? "bg-violet-500 text-white" : "text-slate-500"
                    }`}
                  >
                    Voice Call
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {chatLog.map((m, i) => (
                  <div key={i} className={`flex ${m.role === "patient" ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        m.role === "patient"
                          ? "bg-cyan-600 text-white"
                          : "bg-slate-100 text-slate-900 border border-slate-300"
                      }`}
                    >
                      <div className="text-[10px] uppercase tracking-wide opacity-70 mb-1">
                        {m.role === "patient" ? simPatient : clinic.secretary_name} • {m.channel}
                      </div>
                      {m.text}
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSimulateSend} className="p-3 border-t border-slate-200 flex gap-2">
                <input
                  value={simMessage}
                  onChange={(e) => setSimMessage(e.target.value)}
                  placeholder='Try: "I want to book an appointment today" or "Urgent chest pain"'
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-4 rounded-xl inline-flex items-center gap-1.5 text-sm cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </div>

            <div className="bg-white shadow-sm border border-slate-200 rounded-2xl p-4 space-y-4 h-fit">
              <h3 className="font-semibold text-sm">Patient Profile (Demo)</h3>
              <div className="space-y-2">
                <label className="text-xs text-slate-500">Patient Name</label>
                <input
                  value={simPatient}
                  onChange={(e) => setSimPatient(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-slate-500">Phone Number</label>
                <input
                  value={simPhone}
                  onChange={(e) => setSimPhone(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <p className="text-xs text-slate-500 font-medium">Quick Test Prompts:</p>
                {[
                  "I want to book an appointment today",
                  "Urgent shortness of breath and dizziness",
                  "What is the consultation fee?",
                  "Where is the clinic address?",
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setSimMessage(prompt)}
                    className="w-full text-left text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-3 py-2 rounded-lg text-slate-700 transition cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {activeTab === "alerts" && (
          <section className="space-y-3">
            {clinicAlerts.map((alert) => (
              <div
                key={alert.id}
                className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                  alert.severity === "urgent"
                    ? "bg-rose-50 border-rose-500/40"
                    : "bg-white shadow-sm border-slate-200"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {alert.severity === "urgent" ? (
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                    ) : (
                      <Bell className="w-4 h-4 text-emerald-600" />
                    )}
                    <span className="font-semibold text-sm">{alert.title}</span>
                    <span className="text-xs text-slate-500">• {alert.created_at}</span>
                  </div>
                  <p className="text-sm text-slate-700">{alert.body}</p>
                </div>
                {!alert.is_read && (
                  <button
                    onClick={() => markAlertRead(alert.id)}
                    className="text-xs bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg text-slate-800 cursor-pointer shrink-0"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            ))}
          </section>
        )}

        {activeTab === "report" && (
          <section className="bg-white shadow-sm border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold">End-of-Day Summary Report — {clinic.doctor_name}</h3>
            <p className="text-sm text-slate-500">
              Automatically synced to the doctor via WhatsApp & Email every night at 10:00 PM.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Total Patients Handled by AI</div>
                <div className="text-2xl font-bold mt-1">{clinicAppointments.length}</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Channel Breakdown</div>
                <div className="text-sm font-medium mt-2">
                  WhatsApp: {whatsappCount} • Voice Calls: {voiceCount}
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-500">Estimated Front-Desk Revenue</div>
                <div className="text-2xl font-bold text-emerald-600 mt-1">
                  {estimatedRevenue.toLocaleString()} EGP
                </div>
              </div>
            </div>
          </section>
        )}

        {activeTab === "settings" && (
          <section className="bg-white shadow-sm border border-slate-200 rounded-2xl p-6 space-y-4 max-w-2xl">
            <h3 className="text-lg font-bold">Tenant Clinic Settings</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="text-xs text-slate-500 block mb-1">Doctor Name</label>
                <input
                  value={clinic.doctor_name}
                  readOnly
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">AI Secretary Name</label>
                <input
                  value={clinic.secretary_name}
                  readOnly
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">WhatsApp Number</label>
                <input
                  value={clinic.whatsapp_number}
                  readOnly
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Voice AI Number</label>
                <input
                  value={clinic.voice_number}
                  readOnly
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-500 block mb-1">Clinic Address</label>
                <input
                  value={clinic.address}
                  readOnly
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
              </div>
            </div>
            <p className="text-xs text-emerald-600">
              Google OAuth login on clinicalsteps.com is preserved and ready to connect each doctor's clinic.
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
