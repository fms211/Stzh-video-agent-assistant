"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { UNSAFE_PortalProvider } from "react-aria/PortalProvider";
import { LiquidGlassSurface } from "./LiquidGlassSurface";

import {
  Button,
  FieldError,
  Header,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";

export type CreativeSelectOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

export type CreativeSelectGroup = {
  label: string;
  options: readonly CreativeSelectOption[];
};

type Props = {
  "aria-label": string;
  value: string | null;
  placeholder: string;
  groups: readonly CreativeSelectGroup[];
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  className?: string;
  describedBy?: string;
  kind?: "style" | "camera" | "ratio" | "time";
};

function glyphStyle(kind: Props["kind"], value: string) {
  if (kind === "time") return { "--seconds": Math.min(100,Number(value)*100/15)+"%" } as CSSProperties;
  if (kind !== "ratio" || !/^\d+:\d+$/.test(value)) return;
  const [w,h]=value.split(":").map(Number);
  const scale=22/Math.max(w,h);
  return { "--frame-w":w*scale+"px", "--frame-h":h*scale+"px" } as CSSProperties;
}

/** 统一选择菜单；react-aria-components 提供键盘、校验、Escape 与焦点返回。 */
export function CreativeSelect({ "aria-label": ariaLabel, value, placeholder, groups, onChange, disabled, required, name, id, className, describedBy, kind }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [portal, setPortal] = useState<HTMLElement | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [fieldsetDisabled, setFieldsetDisabled] = useState(false);
  useEffect(() => {
    setPortal(host.current?.closest("dialog") ?? undefined);
    const ancestors: HTMLElement[] = [];
    for (let node = host.current?.parentElement; node; node = node.parentElement) ancestors.push(node);
    const sync = () => setFieldsetDisabled(ancestors.some(node => {
      // React Aria temporarily makes the trigger's ancestors inert while its
      // own modal popover is open. That is focus isolation, not form disabling.
      // Native inert still blocks interaction with genuinely hidden modes.
      if (!(node instanceof HTMLFieldSetElement) || !node.disabled) return false;
      const legend = Array.from(node.children).find(child => child.tagName === "LEGEND");
      return !legend?.contains(host.current);
    }));
    sync();
    const observer = new MutationObserver(sync);
    for (const node of ancestors) if (node instanceof HTMLFieldSetElement) observer.observe(node, { attributes: true, attributeFilter: ["disabled"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (disabled || fieldsetDisabled) setOpen(false); }, [disabled, fieldsetDisabled]);
  useEffect(() => {
    const menu=list.current;
    const trigger=host.current?.querySelector?.<HTMLElement>(".creative-select__trigger");
    if(!open || !menu || !trigger)return;
    const panel=menu.closest<HTMLElement>(".creative-select__popover");
    let last: HTMLElement | null=null;
    let scheduled = 0;
    const draw=()=>{
      scheduled=0;
      trigger.dataset.popupDirection=panel?.dataset.placement || "bottom";
      const row = menu.querySelector<HTMLElement>("[data-focus-visible][role=option]") ??
        menu.querySelector<HTMLElement>("[data-hovered][role=option]:not([data-disabled])") ??
        menu.querySelector<HTMLElement>("[data-focused][role=option]");
      menu.toggleAttribute("data-track-row",!!row);
      if(!row){last=null;return}
      const rect=row.getBoundingClientRect();
      const parent=menu.getBoundingClientRect();
      const adjacent=last && last!==row && Math.abs(last.getBoundingClientRect().top-rect.top)<=Math.max(rect.height,last.offsetHeight)+12;
      if(last!==row) menu.toggleAttribute("data-slide-row",!!adjacent);
      last=row;
      menu.style.setProperty("--row-top",rect.top-parent.top+menu.scrollTop-menu.clientTop+"px");
      menu.style.setProperty("--row-left",rect.left-parent.left+"px");
      menu.style.setProperty("--row-height",rect.height+"px");
      menu.style.setProperty("--row-width",rect.width+"px");
    };
    const queue=()=>{if(!scheduled)scheduled=requestAnimationFrame(draw)};
    const observer=new MutationObserver(queue);
    observer.observe(menu,{subtree:true,childList:true,attributes:true,attributeFilter:["data-focused","data-hovered","data-focus-visible"]});
    if(panel)observer.observe(panel,{attributes:true,attributeFilter:["data-placement"]});
    const resize=new ResizeObserver(queue);
    resize.observe(menu);
    menu.addEventListener("scroll",queue,{passive:true});
    draw();
    return ()=>{
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(scheduled);
      menu.removeEventListener("scroll",queue);
      delete trigger.dataset.popupDirection;
    };
  }, [open]);
  return (
    <UNSAFE_PortalProvider getContainer={portal ? () => portal : undefined}>
    <Select
      ref={host}
      name={name}
      isRequired={required}
      validationBehavior="native"
      validate={() => required && (!value || value === "studio:") ? "请选择一项" : null}
      aria-label={ariaLabel}
      className={`creative-select${className ? ` ${className}` : ""}`}
      isDisabled={disabled || fieldsetDisabled}
      isOpen={open && !disabled && !fieldsetDisabled}
      onOpenChange={setOpen}
      aria-describedby={describedBy}
      placeholder={placeholder}
      selectedKey={value ?? null}
      onSelectionChange={(key) => { if (!disabled && !fieldsetDisabled) onChange(key === null ? "" : String(key)); }}
    >
      <Button id={id} className="creative-select__trigger">
        <SelectValue className="creative-select__value" />
        <span aria-hidden="true" className="creative-select__chevron">⌄</span>
      </Button>
      <Popover className="creative-select__popover" offset={8} data-studio-kind={kind}
        data-brief={groups.length === 1 && groups[0].label === ariaLabel ? "" : undefined}>
        <LiquidGlassSurface variant="popover" className="liquid-popover-surface" aria-hidden="true">{null}</LiquidGlassSurface>
        <ListBox ref={list} aria-label={ariaLabel} className="creative-select__listbox">
          {groups.map((group) => (
            <ListBoxSection key={group.label} className="creative-select__group">
              <Header className="creative-select__group-label">{group.label}</Header>
              {group.options.map((option) => (
                <ListBoxItem key={option.value} id={option.value} isDisabled={option.disabled} textValue={option.label} className="creative-select__option" style={glyphStyle(kind,option.value)}>
                  <span>{kind === "ratio" && option.value === "adaptive" ? "自适应" : option.label}</span>
                  {option.description ? <small>{option.description}</small> : null}
                </ListBoxItem>
              ))}
            </ListBoxSection>
          ))}
        </ListBox>
      </Popover>
      <FieldError className="creative-select__error">请选择{ariaLabel}。</FieldError>
    </Select>
    </UNSAFE_PortalProvider>
  );
}
