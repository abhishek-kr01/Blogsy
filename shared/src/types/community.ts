export type ArticleActivity = {
  saved: boolean;
  liked: boolean;
  likes: number;
  historyEnabled: boolean;
  historyGeneration: number;
};
export type LibraryEntry = {
  id: string;
  article?: { title: string; slug: string };
  date: string;
  progress?: number;
  comment?: DiscussionComment;
};
export type DiscussionComment = {
  id: string;
  name: string;
  author: boolean;
  text: string;
  date: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "REMOVED" | "DELETED";
  version?: number;
  pinned: boolean;
  likes: number;
  replies?: number;
  replyToId?: string;
  pendingText?: string;
};
export type CommunityPreferences = {
  historyEnabled: boolean;
  historyGeneration: number;
  replies: boolean;
  publication?: boolean;
  replyEmail?: boolean;
  feedbackEmail?: boolean;
};
export type CommunityNotification = {
  id: string;
  message: string;
  href?: string;
  read: boolean;
  date: string;
};
export type DiscussionPage = {
  enabled: boolean;
  likes: number;
  items: DiscussionComment[];
  focused?: boolean;
  focusedReply?: DiscussionComment;
};
