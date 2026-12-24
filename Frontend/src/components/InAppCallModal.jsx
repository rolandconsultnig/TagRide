import { Phone, PhoneCall, PhoneOff, Mic, MicOff, X } from "lucide-react";
import { useContext, useEffect, useRef, useState } from "react";
import { SocketDataContext } from "../contexts/SocketContext";

// ITU-T G.711 μ-law codec (matches Android InAppVoiceCallEngine 8 kHz 100ms chunks)
function linearToUlaw(sampleIn) {
  let sign = 0;
  let sample = sampleIn;
  if (sample < 0) {
    sample = -sample;
    sign = 0x80;
  }
  if (sample > 32635) sample = 32635;
  sample += 0x84;
  let exponent = 7;
  for (let expMask = 0x4000; exponent > 0 && (sample & expMask) === 0; exponent -= 1, expMask >>= 1);
  const mantissa = (sample >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

function ulawToLinear(uByte) {
  const ulaw = ~uByte & 0xff;
  const sign = ulaw & 0x80;
  const exponent = (ulaw >> 4) & 0x07;
  const mantissa = ulaw & 0x0f;
  let sample = ((mantissa << 3) + 0x84) << exponent;
  sample -= 0x84;
  return sign ? -sample : sample;
}

export default function InAppCallModal({
  rideId,
  peerName = "Participant",
  phoneNumber = "",
  callerName = "TagRide User",
  openChooser,
  onCloseChooser,
}) {
  const { socket } = useContext(SocketDataContext);
  const [callStatus, setCallStatus] = useState("idle"); // idle | outgoing | incoming | connected
  const [activePeer, setActivePeer] = useState(peerName);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const mutedRef = useRef(false);
  const audioCtxRef = useRef(null);
  const streamRef = useRef(null);
  const processorRef = useRef(null);
  const nextPlayTimeRef = useRef(0);

  mutedRef.current = muted;

  const stopAudio = () => {
    try {
      processorRef.current?.disconnect();
      processorRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      audioCtxRef.current?.close();
      audioCtxRef.current = null;
    } catch {
      // ignore cleanup errors
    }
  };

  const startAudio = async (targetRideId) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 8000 });
      audioCtxRef.current = ctx;
      nextPlayTimeRef.current = ctx.currentTime;

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(1024, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (ev) => {
        if (mutedRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        const bytes = new Uint8Array(input.length);
        for (let i = 0; i < input.length; i += 1) {
          const pcm = Math.max(-32768, Math.min(32767, Math.round(input[i] * 32767)));
          bytes[i] = linearToUlaw(pcm);
        }
        let binary = "";
        for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
        socket.emit("call-audio", { rideId: targetRideId, audio: btoa(binary) });
      };

      source.connect(processor);
      processor.connect(ctx.destination);
    } catch {
      // mic permission denied
    }
  };

  useEffect(() => {
    if (callStatus !== "connected") {
      setSeconds(0);
      return undefined;
    }
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [callStatus]);

  useEffect(() => {
    if (!socket) return undefined;

    const onIncoming = (data) => {
      if (rideId && data?.rideId && String(data.rideId) !== String(rideId)) return;
      setActivePeer(data?.callerName || peerName);
      setCallStatus("incoming");
    };
    const onAnswered = () => {
      setCallStatus("connected");
      if (rideId) startAudio(rideId);
    };
    const onEnded = () => {
      stopAudio();
      setCallStatus("idle");
      setMuted(false);
    };
    const onAudio = (data) => {
      const ctx = audioCtxRef.current;
      if (!ctx || !data?.audio) return;
      try {
        const bin = atob(data.audio);
        const buf = ctx.createBuffer(1, bin.length, 8000);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < bin.length; i += 1) {
          ch[i] = ulawToLinear(bin.charCodeAt(i)) / 32768;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        const now = ctx.currentTime;
        const startAt = Math.max(now, nextPlayTimeRef.current);
        src.start(startAt);
        nextPlayTimeRef.current = startAt + buf.duration;
      } catch {
        // ignore bad audio chunk
      }
    };

    socket.on("call-incoming", onIncoming);
    socket.on("call-answered", onAnswered);
    socket.on("call-ended", onEnded);
    socket.on("call-audio", onAudio);
    return () => {
      socket.off("call-incoming", onIncoming);
      socket.off("call-answered", onAnswered);
      socket.off("call-ended", onEnded);
      socket.off("call-audio", onAudio);
      stopAudio();
    };
  }, [peerName, rideId, socket]);

  const startInAppCall = () => {
    onCloseChooser?.();
    if (!rideId) return;
    setActivePeer(peerName);
    setCallStatus("outgoing");
    socket.emit("call-offer", { rideId, callerName });
  };

  const answerCall = () => {
    if (!rideId) return;
    socket.emit("call-answer", { rideId });
    setCallStatus("connected");
    startAudio(rideId);
  };

  const endCall = (reason = "ended") => {
    if (rideId) socket.emit("call-end", { rideId, reason });
    stopAudio();
    setCallStatus("idle");
    setMuted(false);
  };

  const timerLabel = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <>
      {openChooser && callStatus === "idle" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Call {peerName}</h3>
              <button onClick={onCloseChooser} type="button" className="text-slate-400 hover:text-slate-700">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-slate-500">Choose how you want to place this call:</p>

            <button
              onClick={startInAppCall}
              type="button"
              className="flex w-full items-center gap-3 rounded-xl bg-emerald-50 p-3.5 text-left hover:bg-emerald-100"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-700 text-white">
                <PhoneCall size={18} />
              </span>
              <div>
                <p className="text-sm font-bold text-emerald-950">In-App Call (Free)</p>
                <p className="text-xs text-emerald-700">Uses internet data · ₦0 airtime · Private number</p>
              </div>
            </button>

            <a
              href={phoneNumber ? `tel:${phoneNumber}` : "#"}
              onClick={onCloseChooser}
              className="flex w-full items-center gap-3 rounded-xl bg-slate-100 p-3.5 text-left hover:bg-slate-200"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#800000] text-white">
                <Phone size={18} />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900">Normal Network Call</p>
                <p className="text-xs text-slate-600">{phoneNumber ? `Dial ${phoneNumber} via phone network` : "Phone number unavailable"}</p>
              </div>
            </a>
          </div>
        </div>
      )}

      {callStatus !== "idle" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c070b]/95 p-6 text-white">
          <div className="w-full max-w-sm text-center space-y-4">
            <span className="inline-block rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
              {callStatus === "incoming"
                ? "Incoming TagRide In-App Call"
                : callStatus === "outgoing"
                  ? "Calling In-App (Free)…"
                  : `In-App Call · ${timerLabel}`}
            </span>
            <h2 className="text-2xl font-extrabold">{activePeer}</h2>
            <p className="text-xs text-rose-100/80">
              {callStatus === "incoming"
                ? "Tap Answer to talk free inside TagRide"
                : callStatus === "outgoing"
                  ? "Ringing on their TagRide app…"
                  : muted
                    ? "Microphone muted"
                    : "Connected · Encrypted voice"}
            </p>

            {callStatus === "incoming" ? (
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => endCall("declined")}
                  type="button"
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-red-600 py-3 font-bold"
                >
                  <PhoneOff size={18} /> Decline
                </button>
                <button
                  onClick={answerCall}
                  type="button"
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-bold"
                >
                  <PhoneCall size={18} /> Answer
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-4">
                <div className="flex gap-3">
                  <button
                    onClick={() => setMuted((m) => !m)}
                    type="button"
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-white/25 py-2.5 text-sm font-semibold"
                  >
                    {muted ? <MicOff size={16} /> : <Mic size={16} />} {muted ? "Unmute" : "Mute"}
                  </button>
                  <button
                    onClick={() => endCall("ended")}
                    type="button"
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-bold"
                  >
                    <PhoneOff size={16} /> End Call
                  </button>
                </div>
                {phoneNumber && (
                  <a
                    href={`tel:${phoneNumber}`}
                    onClick={() => endCall("switched_to_gsm")}
                    className="inline-block text-xs font-semibold text-amber-300 underline"
                  >
                    Switch to Normal Network Call ({phoneNumber})
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
