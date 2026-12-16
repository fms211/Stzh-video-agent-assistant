import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import { cleanHeadingText } from "@/app/lib/heading-text";

function cleanLast(children: ReactNode): ReactNode {
  if (typeof children === "string") return cleanHeadingText(children);
  if (isValidElement<{ children?: ReactNode }>(children)) {
    if (typeof children.type === "string" && ["a", "code", "pre"].includes(children.type)) return children;
    return children.props.children === undefined ? children : cloneElement(children, { children: cleanLast(children.props.children) });
  }
  if (Array.isArray(children)) {
    const nodes = Children.toArray(children);
    for (let index = nodes.length - 1; index >= 0; index--) {
      const node = nodes[index];
      if (typeof node === "string" && !node.trim()) continue;
      if (isValidElement(node) && node.type === "svg") continue;
      nodes[index] = cleanLast(node) as typeof node; break;
    }
    return nodes;
  }
  return children;
}
export default function HeadingContent({ children }: { children: ReactNode }) { return <>{cleanLast(children)}</>; }
