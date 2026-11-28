'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, apiForm, apiGet } from '../../../api';
import { useApp } from '../../../AppContext';
import { serverError } from './helpers';
import { MessageIcon, MicIcon } from './Icons';

interface ChatContact {
  id: number;
  name: string;
  avatar?: string | null;
  specialty?: string | null;
  unread_count?: number;
  last_message_text?: string | null;
}

interface ChatMessage {
  id: number;
  sender_id: number;
  message_type?: string;
  message_text?: string;
  media_url?: string | null;
  voice_note_url?: string | null;
  duration_seconds?: number;
  created_at?: string;
}

function messageDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function ChatWindow({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { refreshUnread, toast } = useApp();

  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [search, setSearch] = useState('');
  const [activeContact, setActiveContact] = useState<ChatContact | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messageText, setMessageText] = useState('');
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordElapsed, setRecordElapsed] = useState(0);

  const activeIdRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);

  const loadMessages = useCallback(async (userId: number) => {
    try {
      const data = await apiGet<{ messages?: ChatMessage[]; unread_messages_count?: number }>('get_messages', { other_user_id: userId });
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      if (Number(data.unread_messages_count ?? 0) === 0) void refreshUnread();
    } catch {
      setMessages([]);
    }
  }, [refreshUnread]);

  const selectContact = useCallback((contact: ChatContact) => {
    activeIdRef.current = contact.id;
    setActiveContact(contact);
    setChatOpen(true);
    setMessages([]);
    setPlayingIndex(null);
    void loadMessages(contact.id);
  }, [loadMessages]);

  const loadContacts = useCallback(async () => {
    try {
      const data = await apiGet<{ contacts?: ChatContact[] }>('get_chat_contacts');
      const list = Array.isArray(data.contacts) ? data.contacts : [];
      setContacts(list);
      if (!activeIdRef.current && window.innerWidth > 700 && list[0]) selectContact(list[0]);
    } catch {
      setContacts([]);
    }
  }, [selectContact]);

  const loadUnread = useCallback(async () => {
    try {
      await api('get_unread_message_count');
    } catch {
      // The shared AppContext counter remains as-is.
    }
    void refreshUnread();
  }, [refreshUnread]);

  useEffect(() => {
    if (!open) {
      void loadUnread();
      return;
    }
    void loadContacts();
    void loadUnread();
  }, [loadContacts, loadUnread, open]);

  useEffect(() => () => {
    if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
    } catch {
      // Recorder may already be stopped.
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    audioRef.current?.pause();
  }, []);

  const filteredContacts = contacts.filter((contact) =>
    (contact.name || '').toLowerCase().includes(search.toLowerCase().trim()),
  );

  const sendTextMessage = useCallback(async () => {
    const receiverId = activeIdRef.current;
    const text = messageText.trim();
    if (!receiverId || !text) return;
    const form = new FormData();
    form.append('receiver_id', String(receiverId));
    form.append('message_text', text);
    try {
      await apiForm('send_message', form);
      setMessageText('');
      await loadMessages(receiverId);
      void loadContacts();
      void loadUnread();
    } catch (error) {
      toast(serverError(error, 'Failed to send message.'), 'error');
    }
  }, [loadContacts, loadMessages, loadUnread, messageText, toast]);

  const sendVoiceNote = useCallback(async () => {
    const receiverId = activeIdRef.current;
    if (!receiverId) return;
    const durationSeconds = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
    const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
    const form = new FormData();
    form.append('receiver_id', String(receiverId));
    form.append('duration_seconds', String(durationSeconds));
    form.append('audio_data', blob, 'voice_note.webm');
    try {
      await apiForm('send_voice_note', form);
      await loadMessages(receiverId);
      void loadContacts();
      void loadUnread();
    } catch (error) {
      toast(serverError(error, 'Failed to send voice note.'), 'error');
    } finally {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      chunksRef.current = [];
    }
  }, [loadContacts, loadMessages, loadUnread, toast]);

  const toggleVoiceRecording = useCallback(async () => {
    if (recording) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      setRecording(false);
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('unsupported');
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => void sendVoiceNote();
      recorder.start();
      recordStartRef.current = Date.now();
      setRecordElapsed(0);
      setRecording(true);
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = window.setInterval(() => {
        setRecordElapsed(Math.round((Date.now() - recordStartRef.current) / 1000));
      }, 500);
    } catch {
      toast('Microphone access denied or audio recording unsupported.', 'error');
    }
  }, [recording, sendVoiceNote, toast]);

  const toggleAudio = useCallback((url: string, index: number) => {
    if (audioRef.current) {
      audioRef.current.pause();
      const previous = audioRef.current;
      setPlayingIndex(null);
      audioRef.current = null;
      if (previous.src === url || previous.src === new URL(url, window.location.href).href) return;
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingIndex(index);
    audio.onended = () => {
      setPlayingIndex(null);
      audioRef.current = null;
    };
    void audio.play().catch(() => {
      setPlayingIndex(null);
      audioRef.current = null;
    });
  }, []);

  const messageNodes: ReactNode[] = [];
  let lastDay = '';
  let lastSender: number | null = null;
  messages.forEach((message, index) => {
    const date = messageDate(message.created_at);
    const day = date?.toDateString() ?? '';
    if (day && day !== lastDay) {
      messageNodes.push(
        <div className="ig-day-divider" key={`day-${index}`}>
          {date?.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
        </div>,
      );
      lastDay = day;
      lastSender = null;
    }
    const outgoing = Number(message.sender_id) !== Number(activeIdRef.current);
    const next = messages[index + 1];
    const lastOfGroup = !next || Number(next.sender_id) !== Number(message.sender_id);
    const time = date && lastOfGroup
      ? <div className="ig-msg-time">{date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
      : null;
    const className = `chat-bubble ${outgoing ? 'outgoing' : 'incoming'}${lastSender !== null && lastSender !== message.sender_id ? ' gap-top' : ''}`;
    lastSender = message.sender_id ?? null;
    const audioSrc = message.voice_note_url || message.media_url;
    if (message.message_type === 'audio' && audioSrc) {
      messageNodes.push(
        <div className={className} key={`msg-${message.id ?? index}`}>
          <div className="voice-note-player">
            <button
              type="button"
              className="voice-play-btn"
              onClick={() => toggleAudio(audioSrc, index)}
              aria-label={playingIndex === index ? 'Pause voice note' : 'Play voice note'}
            >
              {playingIndex === index ? '⏸' : '▶'}
            </button>
            <div className="voice-waveform-visual">
              {[10, 16, 8, 14, 12].map((height, bar) => <div className="wave-bar" key={bar} style={{ height }} />)}
            </div>
            <span className="voice-duration-label">{message.duration_seconds || 5}s</span>
          </div>
          {time}
        </div>,
      );
    } else {
      messageNodes.push(
        <div className={className} key={`msg-${message.id ?? index}`}>
          {message.message_text}
          {time}
        </div>,
      );
    }
  });

  const minute = Math.floor(recordElapsed / 60);
  const second = recordElapsed % 60;

  return (
    <>
      <div
        className="modal-backdrop"
        id="modalChatWindow"
        style={{ display: open ? 'flex' : 'none' }}
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div className="modal-dialog ig-dialog">
          <div className="ig-modal-bar">
            <span className="ig-modal-title"><MessageIcon /> Messages</span>
            <button type="button" className="ig-close-btn" onClick={onClose}>✕</button>
          </div>

          <div className={`chat-drawer-container${chatOpen ? ' ig-chat-open' : ''}`} id="igChatShell">
            <div className="chat-contacts-sidebar">
              <div className="ig-side-head">Messages</div>
              <input
                type="text"
                id="chatSearchInput"
                className="ig-chat-search"
                placeholder="Search"
                autoComplete="off"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div id="chatContactsList" className="ig-contact-list">
                {filteredContacts.length === 0 ? (
                  <div className="ig-empty">
                    {contacts.length ? 'No members found.' : 'Sign in as a Media Member to access direct messaging.'}
                  </div>
                ) : filteredContacts.map((contact) => {
                  const unread = Number(contact.unread_count) > 0;
                  return (
                    <div
                      className={`ig-contact${unread ? ' unread' : ''}${Number(activeIdRef.current) === Number(contact.id) ? ' active' : ''}`}
                      key={contact.id}
                      onClick={() => selectContact(contact)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') selectContact(contact);
                      }}
                    >
                      <img className="ig-contact-avatar" src={contact.avatar || undefined} alt="" />
                      <div className="ig-contact-text">
                        <div className="ig-contact-name">{contact.name}</div>
                        <div className="ig-contact-last">{contact.last_message_text || contact.specialty || 'Creator'}</div>
                      </div>
                      {unread ? <span className="ig-unread-dot" /> : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="chat-active-window">
              <div id="chatActiveHeader" className="ig-conv-head">
                <button type="button" className="ig-back-btn" onClick={() => setChatOpen(false)} title="Back">‹</button>
                <img
                  id="chatActiveAvatar"
                  className="ig-head-avatar"
                  src={activeContact?.avatar || undefined}
                  alt=""
                  style={{ display: activeContact?.avatar ? 'block' : 'none' }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div id="chatActiveMemberName">{activeContact?.name || 'Select a contact'}</div>
                  <div id="chatActiveMemberRole">{activeContact?.specialty || 'Creator'}</div>
                </div>
              </div>

              <div id="chatMessagesContainer" className="chat-messages-container">
                {messages.length === 0
                  ? <div className="ig-empty">No messages yet. Say hi or send a voice note!</div>
                  : messageNodes}
              </div>

              <div className="chat-input-controls">
                <button
                  type="button"
                  className={`mic-record-btn${recording ? ' recording' : ''}`}
                  id="voiceRecordBtn"
                  onClick={() => void toggleVoiceRecording()}
                  title="Tap to record a voice note"
                >
                  <MicIcon />
                </button>
                {recording ? (
                  <div id="recordingTimerBadge" style={{ display: 'block', fontSize: 11, fontWeight: 800, color: '#ef4444' }}>
                    ● {minute}:{second < 10 ? '0' : ''}{second}
                  </div>
                ) : (
                  <div id="recordingTimerBadge" style={{ display: 'none', fontSize: 11, fontWeight: 800, color: '#ef4444' }}>● 0:00</div>
                )}
                <input
                  type="text"
                  id="chatTextInput"
                  className="form-input"
                  placeholder="Message..."
                  style={{ borderRadius: 'var(--radius-full)' }}
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void sendTextMessage();
                  }}
                />
                <button type="button" className="ig-send-btn" onClick={() => void sendTextMessage()}>Send</button>
              </div>
            </div>
          </div>
        </div>
      </div>

    </>
  );
}
