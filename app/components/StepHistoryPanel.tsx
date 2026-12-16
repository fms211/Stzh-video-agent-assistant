"use client";

import { useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useCreativeMotion } from "@/app/hooks/useCreativeMotion";
import { elapsedLabel, type StepHistory } from "@/app/lib/step-history";

function Elapsed({ started, elapsed }: { started: number; elapsed?: number }) {
  const [clock, setClock] = useState(0);
  useEffect(() => {
    if (elapsed !== undefined) return;
    const update = () => {
      if(!document.hidden) setClock(Math.max(0,performance.now()-started));
    };
    update();
    const interval = window.setInterval(update,1000);
    document.addEventListener("visibilitychange",update);
    return ()=>{
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange",update);
    };
  },[elapsed,started]);
  return <span className="run-step__elapsed" title="本页观察耗时，含网络与队列等待">
    {elapsed===undefined ? Math.floor(clock/1000)+" 秒" : elapsedLabel(elapsed)}
  </span>;
}

export function StepHistoryPanel({ history }: { history: StepHistory }) {
  const [manual,setManual]=useState<boolean | null>(null);
  const id=useId();
  const { reducedMotion }=useCreativeMotion();
  const { state,rows }=history;
  const open=manual ?? state!=="complete";
  const more=state==="failed"?"查看失败步骤":state==="interrupted"?"已记录的步骤":state==="complete"?"查看过程":"处理记录";
  return <section className="run-summary">
    <button type="button" aria-expanded={open} aria-controls={id} onClick={()=>setManual(!open)}>
      <span className="run-summary__symbol" aria-hidden="true"/>
      <span className="run-summary__title">{more}</span>
      <span className="run-summary__count">{state==="working"?"已记录":"共"} {rows.length} 步</span>
    </button>
    <div id={id}>
      <AnimatePresence initial={false}>
        {open && <motion.ol className="run-steps" initial={{height:0,opacity:.35}} animate={{height:"auto",opacity:1}}
          exit={{height:0,opacity:0}} transition={{duration:reducedMotion?0:.18,ease:[.2,.8,.2,1]}}>
          {rows.map((row,i)=>{
            const phase=i<rows.length-1 || state==="complete"?"done":state==="working"?"now":state;
            return <li className="run-step" data-step={phase} key={row.started+"-"+i}>
              <span className="run-step__state" aria-label={phase==="done"?"已完成":phase==="now"?"进行中":phase==="failed"?"失败":"跟踪中断"}>
                {phase==="done"?"✓":phase==="failed"?"!":i+1}
              </span>
              <span className="run-step__name">{row.label}</span>
              <span className="run-step__tool">{row.source}</span>
              <Elapsed started={row.started} elapsed={row.elapsed}/>
            </li>;
          })}
        </motion.ol>}
      </AnimatePresence>
    </div>
  </section>;
}
