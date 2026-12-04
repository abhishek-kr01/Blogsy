import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "./navigation";
import { Status } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";

export function Identity({
  name,
  initials,
  detail,
}: {
  name: string;
  initials: string;
  detail?: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar initials={initials} />
      <div className="min-w-0 break-words">
        <p className="ds-label">{name}</p>
        {detail && <p className="ds-meta">{detail}</p>}
      </div>
    </div>
  );
}

type CommentProps = {
  name: string;
  initials: string;
  timeLabel: string;
  text: string;
  author?: boolean;
  ownPending?: boolean;
  actions?: ReactNode;
};
export function CommentThread({
  comment,
  replies = [],
}: {
  comment: CommentProps;
  replies?: readonly (CommentProps & { id: string })[];
}) {
  return (
    <article className="grid min-w-0 gap-3 border-b border-border py-4">
      <Comment {...comment} />
      {replies.length > 0 && (
        <ol
          aria-label="Replies"
          className="grid gap-3 border-s border-border ps-3 sm:ms-5 sm:ps-5"
        >
          {replies.map((reply) => (
            <li className="min-w-0" key={reply.id}>
              <Comment {...reply} />
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
function Comment({
  name,
  initials,
  timeLabel,
  text,
  author,
  ownPending,
  actions,
}: CommentProps) {
  return (
    <div className="grid min-w-0 gap-2">
      <Identity name={name} initials={initials} detail={timeLabel} />
      {(author || ownPending) && (
        <div className="flex flex-wrap gap-2">
          {author && <Status tone="info">Author</Status>}
          {ownPending && <Status tone="warning">Pending moderation</Status>}
        </div>
      )}
      <p className="ds-ui whitespace-pre-wrap break-words">{text}</p>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function ReactionButton({
  label,
  pressed,
  children,
  onClick,
}: {
  label: string;
  pressed: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <Button
      variant={pressed ? "secondary" : "ghost"}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

export function SavedArticleRow({
  href,
  title,
  detail,
  action,
}: {
  href?: string;
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3">
      <div className="min-w-0 break-words">
        {href ? (
          <Link className="ds-label" href={href}>
            {title}
          </Link>
        ) : (
          <p className="ds-label">{title}</p>
        )}
        <p className="ds-meta">{detail}</p>
      </div>
      {action}
    </div>
  );
}

export function NotificationItem({
  href,
  title,
  detail,
  unread = false,
}: {
  href: string;
  title: string;
  detail: string;
  unread?: boolean;
}) {
  return (
    <div className="grid gap-1 border-b border-border py-3">
      {unread && <Status tone="info">Unread</Status>}
      <Link className="ds-label w-fit" href={href}>
        {title}
      </Link>
      <p className="ds-meta">{detail}</p>
    </div>
  );
}
