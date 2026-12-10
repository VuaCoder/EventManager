'use client';

import { useEffect, useRef } from 'react';

export const EMAIL_TOKEN_LABELS: Record<string, string> = {
  '{{parentName}}': 'Phụ huynh',
  '{{studentName}}': 'Học sinh',
  '{{mshs}}': 'MSHS',
  '{{className}}': 'Lớp',
};

const TOKEN_REGEX = /(\{\{(?:parentName|studentName|mshs|className)\}\})/g;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeToHtml(value: string, multiline: boolean): string {
  if (!value) return '';
  const parts = value.split(TOKEN_REGEX);
  return parts
    .map((part) => {
      if (EMAIL_TOKEN_LABELS[part]) {
        const label = EMAIL_TOKEN_LABELS[part];
        return `<span contenteditable="false" data-token="${part}" class="mx-0.5 inline-block select-none rounded-[4px] bg-[#EFEFEF] px-1.5 py-0.5 font-mono text-[12px] font-medium leading-tight text-[#EB5757] dark:bg-[#2F2F2F] dark:text-[#FF6B6B]">${label}</span>`;
      }
      const escaped = escapeHtml(part);
      return multiline ? escaped.replace(/\n/g, '<br>') : escaped;
    })
    .join('');
}

function parseFromDom(root: HTMLElement): string {
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += (node.textContent || '').replace(/\u00A0/g, ' ');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const token = el.getAttribute('data-token');
    if (token) {
      out += token;
      return;
    }
    if (el.tagName === 'BR') {
      out += '\n';
      return;
    }
    const isBlock = el.tagName === 'DIV' || el.tagName === 'P';
    if (isBlock && out.length > 0 && !out.endsWith('\n')) {
      out += '\n';
    }
    el.childNodes.forEach(walk);
  };
  root.childNodes.forEach(walk);
  return out;
}

interface TokenRichInputProps {
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
  className?: string;
}

export default function TokenRichInput({
  value,
  onChange,
  multiline = false,
  placeholder = '',
  className = '',
}: TokenRichInputProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastInternalValue = useRef<string>(value);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastInternalValue.current || el.innerHTML === '') {
      el.innerHTML = serializeToHtml(value, multiline);
      lastInternalValue.current = value;
    }
  }, [value, multiline]);

  const syncFromDom = () => {
    const el = editorRef.current;
    if (!el) return;
    const next = parseFromDom(el);
    lastInternalValue.current = next;
    onChange(next);
  };

  const insertTokenAtRange = (token: string, range?: Range | null) => {
    const el = editorRef.current;
    if (!el || !EMAIL_TOKEN_LABELS[token]) return;

    const span = document.createElement('span');
    span.setAttribute('contenteditable', 'false');
    span.setAttribute('data-token', token);
    span.className =
      'mx-0.5 inline-block select-none rounded-[4px] bg-[#EFEFEF] px-1.5 py-0.5 font-mono text-[12px] font-medium leading-tight text-[#EB5757] dark:bg-[#2F2F2F] dark:text-[#FF6B6B]';
    span.textContent = EMAIL_TOKEN_LABELS[token];

    const sel = window.getSelection();
    let activeRange = range;
    if (!activeRange && sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      activeRange = sel.getRangeAt(0);
    }

    if (activeRange) {
      activeRange.deleteContents();
      activeRange.insertNode(span);
      const after = document.createRange();
      after.setStartAfter(span);
      after.collapse(true);
      sel?.removeAllRanges();
      sel?.addRange(after);
    } else {
      el.appendChild(span);
    }

    el.focus();
    syncFromDom();
  };

  return (
    <div className="relative">
      {!value && placeholder && (
        <span className="pointer-events-none absolute left-3.5 top-2.5 text-sm text-black/40 dark:text-white/40">
          {placeholder}
        </span>
      )}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline={multiline}
        onInput={syncFromDom}
        onKeyDown={(e) => {
          if (!multiline && e.key === 'Enter') {
            e.preventDefault();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const token = e.dataTransfer.getData('text/plain');
          if (!EMAIL_TOKEN_LABELS[token]) return;

          let dropRange: Range | null = null;
          const doc = document as Document & {
            caretRangeFromPoint?: (x: number, y: number) => Range | null;
          };
          if (doc.caretRangeFromPoint) {
            dropRange = doc.caretRangeFromPoint(e.clientX, e.clientY);
          }
          insertTokenAtRange(token, dropRange);
        }}
        className={`w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] outline-none focus:border-[#F37021] dark:border-white/15 dark:bg-[#0E1117] dark:text-white ${
          multiline ? 'min-h-[168px] leading-relaxed' : 'min-h-[42px] whitespace-nowrap overflow-x-auto'
        } ${className}`}
      />
    </div>
  );
}

