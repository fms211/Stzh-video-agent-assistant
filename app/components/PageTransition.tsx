"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useVisualSettings } from "@/app/visuals/StarSurface";
import type { WorkspacePage } from "./NavigationBar";

type Props = {
  page: WorkspacePage;
  children: React.ReactNode[];
};

const PAGES: WorkspacePage[] = ["studio", "modelCenter", "tasks", "stats", "gallery"];

export default function PageTransition({ page, children }: Props) {
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [page]);

  // 防御越界（children 与 PAGES 锁步由 test/transition-pages-lockstep 锚定）
  const index = Math.max(0, PAGES.indexOf(page));

  const { reduced } = useVisualSettings();
  const [slide, setSlide] = useState({ index, offset: 0 });
  if (index !== slide.index) {
    setSlide({ index, offset: index > slide.index ? 12 : -12 });
  }
  const offset = reduced ? 0 : slide.offset;

  return (
    <div className="page-transition-container">
      <AnimatePresence mode="wait" initial={false} custom={offset}>
        <motion.div
          key={page}
          className="page-panel active"
          initial={{ opacity: reduced ? 1 : 0, x: offset }}
          animate={{ opacity: 1, x: 0 }}
          variants={{ leave: (x: number) => ({ opacity: 0, x: -x / 2, transition: { duration: x ? 0.08 : 0 } }) }}
          exit="leave"
          transition={{ duration: reduced ? 0 : 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          {children[index]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
