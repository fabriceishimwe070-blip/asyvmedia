'use client';

import { useEffect, useRef, type KeyboardEvent } from 'react';
import { ChatIcon, HeartIcon, ShieldIcon } from './icons';
import type { LiveChatMessage } from './types';

function isGold(message: LiveChatMessage): boolean {
  return String(message.color_tier ?? 'gold').toLowerCase() === 'gold';
}

export function ChatPanel({
  messages,
  pinned,
  input,
  onInput,
  onSend,
  onOpenSuperChat,
}: {
  messages: LiveChatMessage[];
  pinned: LiveChatMessage[];
  input: string;
  onInput: (value: string) => void;
  onSend: () => void;
  onOpenSuperChat: () => void;
}) {
  const streamRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = streamRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      onSend();
    }
  };

  return (
    <div className="live-chat-panel">
      <div className="chat-head-bar">
        <span style={{ fontSize: 13, fontWeight: 800, color: 'white' }}>
          {ChatIcon} Live Chat Stream
        </span>
        <button className="btn-ig-gradient" style={{ padding: '4px 10px', fontSize: 11 }} onClick={onOpenSuperChat}>
          {HeartIcon} Highlight
        </button>
      </div>

      <div className="super-chat-pinned-tray" id="superChatPinnedContainer">
        {pinned.map((message, index) => (
          <div
            className={`super-chat-pill ${isGold(message) ? 'sc-gold' : ''}`}
            key={`${message.id ?? 'local'}-${index}`}
          >
            <strong>★</strong>
            {message.author_name ? ` ${message.author_name}:` : ':'} {message.message_text ?? ''}
          </div>
        ))}
      </div>

      <div className="chat-messages-stream" id="liveChatMessagesContainer" ref={streamRef}>
        {messages.length === 0 ? (
          <div className="chat-msg-row">
            <span className="chat-msg-author" style={{ color: '#fb7185' }}>{ShieldIcon} System:</span>
            <span style={{ color: '#f1f5f9' }}>TELL THE OTHERS TO SEE !!!!!!!</span>
          </div>
        ) : (
          messages.map((message, index) => (
            <div className="chat-msg-row" key={`${message.id ?? 'msg'}-${index}`}>
              {message.author_avatar ? (
                <img src={message.author_avatar} className="story-avatar" style={{ width: 18, height: 18, flexShrink: 0 }} alt="" />
              ) : null}
              <span
                className="chat-msg-author"
                style={{ color: message.author_role === 'admin' ? '#fb7185' : '#38bdf8' }}
              >
                {message.author_name || 'Guest'}:
              </span>
              <span style={{ color: 'white' }}>
                {message.message_type === 'super_chat' ? '★ ' : ''}{message.message_text ?? ''}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="chat-input-box">
        <input
          type="text"
          id="liveChatInput"
          className="form-input"
          placeholder="Say something in live chat..."
          style={{ borderRadius: 'var(--radius-full)' }}
          value={input}
          onChange={(event) => onInput(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button className="btn-ig-gradient" style={{ padding: '8px 16px' }} onClick={onSend}>Chat</button>
      </div>
    </div>
  );
}
