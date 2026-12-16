"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { addAttachments, type SubmissionReceipt } from "@/app/lib/composer-attachments";
import type { WorkspaceView } from "@/app/lib/workspace-view";
import { toast } from "./Toast";
import { Plus, ArrowUp } from "lucide-react";
import { PluginSlot } from "./plugin-slots/PluginSlot";

type Props = {
  viewState?: WorkspaceView;
  receipt?: SubmissionReceipt | null;
  pendingFiles?: File[];
  onPendingChange?: (files: File[]) => void;
  onSubmit: (text: string, files: File[]) => boolean | void;
  disabled?: boolean;
  onFilesAdded?: (files: File[]) => void;
  externalFiles?: File[];
  fillText?: string;
  onTextChange?: (value: string) => void;
};

export default function ChatInput({ viewState, receipt, pendingFiles, onPendingChange, onSubmit, disabled, onFilesAdded, externalFiles, fillText, onTextChange }: Props) {
  const [value, setValue] = useState("");
  const [localFiles, setLocalFiles] = useState<File[]>([]);
  const files = pendingFiles ?? localFiles;
  const setFiles = onPendingChange ?? setLocalFiles;
  const [problems, setProblems] = useState<string[]>([]);
  const [receiving, setReceiving] = useState(false);
  const [posting, setPosting] = useState(false);
  const removeFocus = useRef(-1);
  const anchor = useRef<HTMLDivElement>(null);
  const lastReceipt = useRef(receipt?.id);
  const lastSubmission = useRef<{ text: string; files: File[] } | null>(null);
  const dismissUndo = useRef<(() => void) | null>(null);
  const latest = useRef({ files, disabled, setFiles });
  useLayoutEffect(() => { latest.current = { files, disabled, setFiles }; });
  useEffect(() => () => dismissUndo.current?.(), []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const composingRef = useRef(false);
  const canSend = (value.trim().length > 0 || files.length > 0) && !disabled;

  useEffect(() => {
    if (fillText !== undefined && fillText !== value) {
      setValue(fillText);
      const caret=viewState?.saved.selection;
      if(caret)queueMicrotask(()=>textareaRef.current?.setSelectionRange(caret.start,caret.end));
    }
    // value 只用于避免重复写入；外部草稿才是跨模式恢复来源。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fillText]);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    onTextChange?.(e.target.value);
  };

  const attach = useCallback((batch: File[]) => {
    if (!batch.length || latest.current.disabled) return;
    const result = addAttachments(latest.current.files, batch);
    setProblems(result.errors);
    latest.current.setFiles(result.files);
    const additions=result.files.slice(latest.current.files.length);
    if (additions.length) onFilesAdded?.(additions);
  }, [onFilesAdded]);

  const previousExternal = useRef<File[] | undefined>(undefined);
  useEffect(() => {
    if (externalFiles && previousExternal.current !== externalFiles) attach(externalFiles);
    previousExternal.current = externalFiles;
  }, [attach, externalFiles]);

  const handleFiles = (e: ChangeEvent<HTMLInputElement>) => {
    attach(Array.from(e.target.files || []));
    e.target.value = "";
  };

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const measure = () => {
      const style=getComputedStyle(el);
      const line=parseFloat(style.lineHeight) || 24;
      const narrow=window.innerWidth<=700;
      const limit=Math.min(narrow ? (innerHeight<=780 ? 66 : 94) : 140, innerHeight*(narrow ? .14 : .25));
      const max=Math.ceil(line*Math.max(1,Math.floor(limit/line)));
      el.style.setProperty("--entry-limit",max+"px");
      const offset=el.scrollTop;
      el.style.height="auto";
      el.style.height=Math.min(el.scrollHeight,max)+"px";
      if(el.selectionEnd===el.value.length)el.scrollTop=el.scrollHeight;
      else el.scrollTop=offset;
    };
    measure();
    window.addEventListener("resize",measure);
    return ()=>window.removeEventListener("resize",measure);
  },[value]);

  useLayoutEffect(() => {
    if (removeFocus.current<0) return;
    const buttons=anchor.current?.querySelectorAll<HTMLButtonElement>(".chat-file-chip button");
    const target=buttons?.[Math.min(removeFocus.current,buttons.length-1)] ??
      anchor.current?.querySelector<HTMLButtonElement>(".chat-input-file-btn");
    removeFocus.current=-1;
    target?.focus({preventScroll:true});
  }, [files]);

  const removeFile = (idx: number) => {
    const removed=files[idx];
    removeFocus.current=idx;
    setFiles(files.filter((_,i)=>i!==idx));
    dismissUndo.current?.();
    dismissUndo.current=toast.action("已移除 "+removed.name,"重新加入",()=>{
      const state=latest.current;
      if(state.disabled || !anchor.current?.isConnected) return;
      const result=addAttachments(state.files,[removed]);
      if(result.errors.length) {setProblems(result.errors);return}
      const restored=state.files.slice();
      restored.splice(idx,0,removed);
      state.setFiles(restored);
      textareaRef.current?.focus();
    });
  };

  const clearDraft = useCallback(() => {
    setValue("");
    onTextChange?.("");
    setFiles([]);
    setProblems([]);
    lastSubmission.current=null;
    viewState?.remember({ selection: undefined });
  }, [onTextChange, setFiles, viewState]);

  useEffect(() => {
    if (!receipt || lastReceipt.current===receipt.id) return;
    lastReceipt.current=receipt.id;
    setPosting(false);
    const draft=lastSubmission.current;
    if(!draft) return;
    if(!receipt.accepted) { textareaRef.current?.focus(); return; }
    if(draft.text.trim()===receipt.prompt && value===draft.text && draft.files===files) clearDraft();
  }, [receipt, value, files, clearDraft]);

  const send = () => {
    if (!canSend || composingRef.current) return;
    const accepted=onSubmit(value.trim(),files);
    if(accepted===false)return;
    dismissUndo.current?.();
    if(receipt===undefined)clearDraft();
    else {
      lastSubmission.current={text:value,files};
      setPosting(true);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (composingRef.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div ref={anchor} className="chat-input-anchor edge-glow edge-glow-subtle"
      data-receiving={receiving ? "" : undefined}
      onDragOver={event=>{
        if(!event.dataTransfer.types.includes("Files"))return;
        event.preventDefault();
        event.dataTransfer.dropEffect=disabled?"none":"copy";
        setReceiving(!disabled);
      }}
      onDragLeave={event=>{if(!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget))setReceiving(false);}}
      onDrop={event=>{
        if(!event.dataTransfer.types.includes("Files"))return;
        event.preventDefault();
        setReceiving(false);
        attach(Array.from(event.dataTransfer.files));
      }}>
      {/* 插件槽位：chat.composer.actions（additive，Mock 阶段无贡献时不渲染） */}
      <PluginSlot slot="chat.composer.actions" contributions={[]} projectId="project-a" />
      {problems.length>0 && <div className="dropped-warning" role="alert">
        <span>{problems.join("。")}</span>
        <button type="button" onClick={()=>fileInputRef.current?.click()}>重选</button>
        <button type="button" aria-label="移除附件提示" onClick={()=>setProblems([])}>×</button>
      </div>}
      {files.length > 0 && (
        <div className="chat-file-preview">
          {files.map((f, i) => (
            <span key={f.name + i} className="chat-file-chip" title={f.name}>
              {f.name}
              <button type="button" disabled={disabled} onClick={() => removeFile(i)} aria-label={`移除 ${f.name}`}>
                &times;
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="chat-input-capsule">
        <button
          type="button"
          className="chat-input-file-btn"
          onClick={() => fileInputRef.current?.click()}
          aria-label="上传文件"
          disabled={disabled}
        >
          <Plus size={16} strokeWidth={1.8} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.pdf,.docx,.xlsx,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
          className="hidden"
          onChange={handleFiles}
        />
        <textarea
          ref={textareaRef}
          className="chat-input-textarea"
          rows={1}
          value={value}
          onChange={handleChange}
          onKeyDown={onKeyDown}
          onBlur={event => viewState?.remember({ selection: {
            start: event.currentTarget.selectionStart, end: event.currentTarget.selectionEnd,
          } })}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          aria-label="创作要求"
          placeholder="描述你想生成的视频，或上传参考文件..."
          disabled={disabled}
        />
        <button
          type="button"
          className="chat-input-send-btn"
          onClick={send}
          disabled={!canSend}
          data-ready={canSend ? "" : undefined}
          data-submitted={posting && disabled ? "" : undefined}
          aria-busy={posting && disabled}
          aria-label={posting && disabled ? "正在提交" : "发送"}
        >
          <ArrowUp size={16} strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
