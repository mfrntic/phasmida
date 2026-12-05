'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { FiX } from 'react-icons/fi';
import { useAuthenticatedFetch } from '@/lib/use-authenticated-fetch';
import { getCoreApiBaseUrl } from '@/lib/core-auth-api';

/**
 * Admin-only user selector: type part of an email, pick a user from the
 * suggestions. Calls `onChange({ id, email })` on pick and `onChange(null)`
 * when cleared or when the text no longer matches the picked user.
 */
export default function UserPicker({ value, onChange, placeholder = 'Search by email…', inputStyle, id }) {
  const authedFetch = useAuthenticatedFetch();
  const coreApiBaseUrl = getCoreApiBaseUrl();

  const [text, setText] = useState(value?.email || '');
  const [results, setResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef(null);
  const listboxId = useId();

  // Reflect a value set from outside (e.g. preselected owner). Clearing is
  // handled locally so typing after a pick doesn't wipe the input.
  useEffect(() => {
    if (!value?.email) return;
    queueMicrotask(() => setText(value.email));
  }, [value?.email]);

  useEffect(() => {
    if (!isOpen || !coreApiBaseUrl) return undefined;
    const q = text.trim();
    if (value && q === value.email) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const params = new URLSearchParams({ limit: '8' });
        if (q) params.set('q', q);
        const res = await authedFetch(`${coreApiBaseUrl}/admin/users?${params.toString()}`);
        const payload = await res.json().catch(() => null);
        if (!cancelled) {
          setResults(res.ok && Array.isArray(payload?.data) ? payload.data : []);
          setHighlight(0);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [authedFetch, coreApiBaseUrl, isOpen, text, value]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handlePointerDown(event) {
      if (!wrapRef.current?.contains(event.target)) setIsOpen(false);
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  function pick(user) {
    setText(user.email);
    setIsOpen(false);
    onChange({ id: user.id, email: user.email });
  }

  function handleTextChange(nextText) {
    setText(nextText);
    setIsOpen(true);
    if (value && nextText !== value.email) onChange(null);
  }

  function handleKeyDown(event) {
    if (!isOpen || results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight((h) => (h + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((h) => (h - 1 + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pick(results[highlight]);
    } else if (event.key === 'Escape') {
      event.stopPropagation();
      setIsOpen(false);
    }
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <input
        id={id}
        type="text"
        autoComplete="off"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-autocomplete="list"
        value={text}
        placeholder={placeholder}
        onChange={(e) => handleTextChange(e.target.value)}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        style={{ ...inputStyle, paddingRight: 32 }}
      />
      {text ? (
        <button
          type="button"
          aria-label="Clear user"
          onClick={() => { setText(''); setResults([]); onChange(null); }}
          style={{
            position: 'absolute', right: 6, bottom: 6, background: 'transparent', border: 0,
            color: 'inherit', opacity: 0.6, cursor: 'pointer', padding: 4, display: 'flex',
          }}
        >
          <FiX aria-hidden="true" />
        </button>
      ) : null}

      {isOpen && !(value && text === value.email) ? (
        <ul
          id={listboxId}
          role="listbox"
          style={{
            position: 'absolute', zIndex: 1100, left: 0, right: 0, top: '100%', marginTop: 4,
            listStyle: 'none', padding: 4, maxHeight: 260, overflowY: 'auto',
            background: 'var(--surface, #1b1f1c)', border: '1px solid var(--border, #444)', borderRadius: 6,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
          }}
        >
          {isSearching && results.length === 0 ? (
            <li style={{ padding: '8px 10px', opacity: 0.7 }}>Searching…</li>
          ) : null}
          {!isSearching && results.length === 0 ? (
            <li style={{ padding: '8px 10px', opacity: 0.7 }}>No users found</li>
          ) : null}
          {results.map((user, index) => (
            <li
              key={user.id}
              role="option"
              aria-selected={index === highlight}
              onMouseDown={(e) => { e.preventDefault(); pick(user); }}
              onMouseEnter={() => setHighlight(index)}
              style={{
                padding: '8px 10px', borderRadius: 4, cursor: 'pointer',
                display: 'flex', justifyContent: 'space-between', gap: 8,
                background: index === highlight ? 'rgba(127,127,127,0.18)' : 'transparent',
              }}
            >
              <span>{user.email}</span>
              <span style={{ opacity: 0.6, fontSize: '0.85em' }}>{user.role}{user.plan ? ` · ${user.plan}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
