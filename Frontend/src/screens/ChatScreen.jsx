import axios from "axios";
import { ArrowLeft, Send } from "lucide-react";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { SocketDataContext } from "../contexts/SocketContext";
import Console from "../utils/console";
import Loading from "./Loading";
import { getStoredUserData } from "../utils/session";

function ChatScreen() {
  const { rideId, userType } = useParams();
  const navigation = useNavigate();
  const scrollableDivRef = useRef(null);
  const { socket } = useContext(SocketDataContext);

  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [userData, setUserData] = useState(null);
  const [sending, setSending] = useState(false);

  const currentUser = getStoredUserData()?.data?._id || null;
  const normalizedRole = userType === "driver" || userType === "captain" ? "driver" : "user";

  const scrollToBottom = () => {
    if (scrollableDivRef.current) {
      scrollableDivRef.current.scrollTop = scrollableDivRef.current.scrollHeight;
    }
  };

  const loadChatDetails = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token || !rideId) return;
    try {
      const response = await axios.get(
        `${import.meta.env.VITE_SERVER_URL}/ride/chat-details/${rideId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            token,
          },
        }
      );
      const payload = response.data?.data || response.data;
      if (
        currentUser &&
        payload?.user?._id &&
        payload?.driver?._id &&
        String(currentUser) !== String(payload.user._id) &&
        String(currentUser) !== String(payload.driver._id)
      ) {
        Console.log("You are not authorized to view this chat.");
        navigation(-1);
        return;
      }
      setMessages(Array.isArray(payload?.messages) ? payload.messages : []);
      if (normalizedRole === "user") {
        setUserData(payload?.driver || { fullname: { firstname: "Your", lastname: "Driver" } });
      } else {
        setUserData(payload?.user || { fullname: { firstname: "Your", lastname: "Rider" } });
      }
      socket.emit("join-room", rideId);
    } catch (error) {
      Console.log("Could not load chat details:", error?.message);
    }
  }, [currentUser, navigation, normalizedRole, rideId, socket]);

  const sendMessage = async (e) => {
    e.preventDefault();
    const clean = message.trim();
    if (!clean || sending) return;

    const token = localStorage.getItem("token");
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setMessage("");
    setMessages((prev) => [...prev, { msg: clean, by: normalizedRole, time }]);
    setSending(true);
    try {
      await axios.post(
        `${import.meta.env.VITE_SERVER_URL}/ride/chat-message`,
        { rideId, msg: clean, time },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            token,
          },
        }
      );
    } catch {
      socket.emit("message", { rideId, msg: clean, userType: normalizedRole, time });
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    loadChatDetails();
    const poll = setInterval(loadChatDetails, 4000);

    const handleReceive = (incoming) => {
      if (incoming?.rideId && String(incoming.rideId) !== String(rideId)) return;
      if (!incoming?.msg) return;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.msg === incoming.msg && last.by === incoming.by && last.time === incoming.time) {
          return prev;
        }
        return [...prev, { msg: incoming.msg, by: incoming.by, time: incoming.time || "" }];
      });
    };

    socket.on("receiveMessage", handleReceive);
    return () => {
      clearInterval(poll);
      socket.off("receiveMessage", handleReceive);
    };
  }, [loadChatDetails, rideId, socket]);

  if (!userData) {
    return <Loading />;
  }

  const firstInitial = userData?.fullname?.firstname?.[0] || "T";
  const lastInitial = userData?.fullname?.lastname?.[0] || "R";

  return (
    <div className="flex flex-col h-dvh bg-slate-50">
      <div className="flex h-fit items-center p-3 bg-white border-b border-slate-200 gap-3 shadow-sm">
        <ArrowLeft
          strokeWidth={2.5}
          className="cursor-pointer text-slate-800"
          onClick={() => navigation(-1)}
        />
        <div className="select-none rounded-full w-10 h-10 bg-[#800000] flex items-center justify-center">
          <span className="text-sm font-bold text-white">
            {firstInitial}{lastInitial}
          </span>
        </div>
        <div>
          <h1 className="text-base font-bold text-slate-900 leading-5">
            {userData?.fullname?.firstname || "Ride"} {userData?.fullname?.lastname || "Chat"}
          </h1>
          <p className="text-xs text-emerald-700 font-medium">Live Trip Chat</p>
        </div>
      </div>

      <div className="overflow-y-auto flex-1 p-4 space-y-2" ref={scrollableDivRef}>
        {messages.length === 0 ? (
          <p className="text-center text-sm text-slate-500 mt-10">
            No messages yet. Send a message to coordinate pickup.
          </p>
        ) : (
          messages.map((m, i) => {
            const isMe = m.by === normalizedRole;
            return (
              <div key={i} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                <div
                  className={`${
                    isMe
                      ? "bg-[#800000] text-white rounded-br-none"
                      : "bg-white text-slate-900 border border-slate-200 rounded-bl-none"
                  } rounded-2xl px-3.5 py-2 text-sm max-w-[78%] shadow-sm`}
                >
                  <p className="leading-snug">{m.msg}</p>
                  {m.time && (
                    <div className={`text-[10px] text-right mt-1 ${isMe ? "text-white/75" : "text-slate-400"}`}>
                      {m.time}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        className="flex items-center p-3 bg-white border-t border-slate-200 gap-2"
        onSubmit={sendMessage}
      >
        <input
          placeholder="Type a message..."
          className="flex-1 border border-slate-300 focus:border-[#800000] outline-none rounded-xl px-3.5 py-2.5 text-sm"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          autoFocus
        />
        <button
          disabled={!message.trim() || sending}
          className="cursor-pointer px-4 py-2.5 bg-[#800000] hover:bg-[#660000] disabled:opacity-40 rounded-xl flex items-center justify-center text-white"
          type="submit"
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}

export default ChatScreen;
