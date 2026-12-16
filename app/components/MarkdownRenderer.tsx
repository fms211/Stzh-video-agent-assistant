"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize from "rehype-sanitize";
import SquishSwitch from "./SquishSwitch";
import HeadingContent from "./HeadingContent";

export default function MarkdownRenderer({ content }: { content: string }) {
  return (
    <Markdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight, rehypeSanitize]}
      components={{
        h1({ node: _node, children, ...props }) { return <h1 {...props}><HeadingContent>{children}</HeadingContent></h1>; },
        h2({ node: _node, children, ...props }) { return <h2 {...props}><HeadingContent>{children}</HeadingContent></h2>; },
        h3({ node: _node, children, ...props }) { return <h3 {...props}><HeadingContent>{children}</HeadingContent></h3>; },
        h4({ node: _node, children, ...props }) { return <h4 {...props}><HeadingContent>{children}</HeadingContent></h4>; },
        h5({ node: _node, children, ...props }) { return <h5 {...props}><HeadingContent>{children}</HeadingContent></h5>; },
        h6({ node: _node, children, ...props }) { return <h6 {...props}><HeadingContent>{children}</HeadingContent></h6>; },
        // GFM task lists are read-only; share the site's switch appearance.
        input({ node: _node, type, ...props }) {
          if (type === "checkbox") return <SquishSwitch {...props} disabled aria-label={props.checked ? "已完成的任务" : "未完成的任务"} />;
          return <input type={type} {...props} />;
        },
        // 代码块样式
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || "");
          const isInline = !match;
          if (isInline) {
            return (
              <code className="md-inline-code" {...props}>
                {children}
              </code>
            );
          }
          return (
            <div className="md-code-block">
              <div className="md-code-header">
                <span className="md-code-lang">{match?.[1] || "code"}</span>
              </div>
              <pre>
                <code className={className} {...props}>
                  {children}
                </code>
              </pre>
            </div>
          );
        },
        // 链接新窗口打开
        a({ children, href, ...props }) {
          return (
            <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
              {children}
            </a>
          );
        },
        // 表格
        table({ children, ...props }) {
          return (
            <div className="md-table-wrap">
              <table {...props}>{children}</table>
            </div>
          );
        },
      }}
    >
      {content}
    </Markdown>
  );
}
