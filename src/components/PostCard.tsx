import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  CornerDownRight,
  Edit3,
  Flag,
  Hammer,
  Heart,
  ImagePlus,
  MapPin,
  Maximize2,
  Megaphone,
  MessageCircle,
  Pin,
  Plus,
  Repeat2,
  Share,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { CommunityTopic, Post, PostCategory } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { uploadCommunityImage } from '../services/firestoreService';
import { Avatar } from './Avatar';
import { ResilientImage } from './ResilientImage';

interface PostCardProps {
  post: Post;
  compact?: boolean;
}

export const PostCard: React.FC<PostCardProps> = ({ post, compact = false }) => {
  const {
    toggleLikePost,
    toggleBookmarkPost,
    sharePost,
    addCommentToPost,
    deleteCommentFromPost,
    updatePost,
    deletePost,
    togglePinPost,
    submitReport,
    openExploreWithQuery,
    focusedTarget,
    activeLocality,
    user,
    isAdmin,
    isAuthority,
    showToast,
  } = useNeighbourhood();

  const [commentsOpen, setCommentsOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyToComment, setReplyToComment] = useState<{
    commentId: string;
    authorId: string;
    authorName: string;
    authorHandle: string;
  } | null>(null);
  const [submittingReply, setSubmittingReply] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const [reportedComments, setReportedComments] = useState<Record<string, boolean>>({});
  const [highlighted, setHighlighted] = useState(false);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const scrolledFocusNonceRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      !focusedTarget ||
      focusedTarget.targetId !== post.id ||
      (focusedTarget.targetType !== 'post' && focusedTarget.targetType !== 'comment')
    ) {
      return;
    }

    if (focusedTarget.targetType === 'comment') {
      setCommentsOpen(true);
    }
    setHighlighted(true);
    setHighlightedCommentId(focusedTarget.targetCommentId || null);

    const clearTimer = window.setTimeout(() => {
      setHighlighted(false);
      setHighlightedCommentId(null);
    }, 3400);

    return () => {
      window.clearTimeout(clearTimer);
    };
  }, [focusedTarget, post.id]);

  useEffect(() => {
    if (
      !focusedTarget ||
      focusedTarget.targetId !== post.id ||
      (focusedTarget.targetType !== 'post' && focusedTarget.targetType !== 'comment')
    ) {
      return;
    }
    if (scrolledFocusNonceRef.current === focusedTarget.nonce) return;

    const needsCommentEl = Boolean(focusedTarget.targetCommentId);
    const scrollTimer = window.setTimeout(() => {
      const commentEl = focusedTarget.targetCommentId
        ? document.getElementById(`comment-${focusedTarget.targetCommentId}`)
        : null;
      const postEl = document.getElementById(`post-${post.id}`);
      const targetEl = commentEl || postEl;
      if (targetEl) {
        if (!needsCommentEl || commentEl) {
          scrolledFocusNonceRef.current = focusedTarget.nonce;
        }
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 90);

    return () => {
      window.clearTimeout(scrollTimer);
    };
  }, [focusedTarget, post.comments, post.id]);

  // Author edit & delete states
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editCategory, setEditCategory] = useState<PostCategory>(post.category);
  const [editLocationTag, setEditLocationTag] = useState(post.locationTag || '');
  const [editTopicTags, setEditTopicTags] = useState<string[]>(post.topicTags);
  const [editCustomTag, setEditCustomTag] = useState('');
  const [editImageUrl, setEditImageUrl] = useState<string | null | undefined>(post.imageUrl);
  const [editImageAlt, setEditImageAlt] = useState<string | null | undefined>(post.imageAlt);
  const [uploadingEditImage, setUploadingEditImage] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingPost, setDeletingPost] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  const isCritical = post.category === PostCategory.CriticalAlert;
  const isOfficial = post.category === PostCategory.OfficialAnnouncement;
  const isDevelopmentUpdate =
    isOfficial && post.topicTags.some((t) => t.toLowerCase() === 'developmentupdate');
  const isAuthor = post.authorId === user.id;
  const canEdit = isAdmin || (isAuthor && (isAuthority || (!isCritical && !isOfficial)));
  const canDelete = isAuthor || isAdmin;
  const isEdited = Boolean(post.updatedAtMs && post.updatedAtMs - post.createdAtMs > 5000);
  const displayCommentsCount = Math.max(post.comments.length, post.commentsCount ?? 0);

  const surfaceClass = isCritical
    ? 'bg-red-50/55 hover:bg-red-50/80 dark:bg-red-950/20 dark:hover:bg-red-950/30'
    : isOfficial || post.pinned
      ? 'bg-teal-50/40 hover:bg-teal-50/65 dark:bg-teal-950/15 dark:hover:bg-teal-950/25'
      : 'bg-white hover:bg-slate-50/70 dark:bg-slate-950 dark:hover:bg-slate-900/45';

  const editableCategories = isAuthority
    ? Object.values(PostCategory)
    : [PostCategory.CommunityUpdate, PostCategory.Discussion];

  const openEditMode = () => {
    setEditContent(post.content);
    setEditCategory(post.category);
    setEditLocationTag(post.locationTag || '');
    setEditTopicTags(post.topicTags);
    setEditCustomTag('');
    setEditImageUrl(post.imageUrl);
    setEditImageAlt(post.imageAlt);
    setIsEditing(true);
    setConfirmDeleteOpen(false);
  };

  const toggleEditTag = (tag: string) => {
    const clean = tag.replace(/^#/, '').trim().slice(0, 40);
    if (!clean) return;
    setEditTopicTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) return prev.filter((t) => t.toLowerCase() !== clean.toLowerCase());
      if (prev.length >= 10) {
        showToast('Up to 10 topic tags allowed');
        return prev;
      }
      return [...prev, clean];
    });
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingEditImage(true);
    try {
      const url = await uploadCommunityImage(user.id, file);
      setEditImageUrl(url);
      setEditImageAlt(file.name);
      showToast('Updated photo uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload photo');
    } finally {
      setUploadingEditImage(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editContent.trim() || uploadingEditImage || savingEdit) return;
    setSavingEdit(true);
    try {
      await updatePost(post.id, {
        content: editContent,
        category: editCategory,
        locationTag: editLocationTag,
        topicTags: editTopicTags,
        imageUrl: editImageUrl,
        imageAlt: editImageAlt,
      });
      setIsEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (deletingPost) return;
    setDeletingPost(true);
    try {
      await deletePost(post.id);
    } finally {
      setDeletingPost(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || submittingReply) return;
    setSubmittingReply(true);
    try {
      await addCommentToPost(
        post.id,
        replyText,
        replyToComment
          ? {
              commentId: replyToComment.commentId,
              authorId: replyToComment.authorId,
              authorName: replyToComment.authorName,
            }
          : undefined
      );
      setReplyText('');
      setReplyToComment(null);
      setCommentsOpen(true);
    } finally {
      setSubmittingReply(false);
    }
  };

  return (
    <>
      <article
        id={`post-${post.id}`}
        className={`border-b border-slate-200 transition-colors duration-300 dark:border-slate-800 ${surfaceClass} ${
          highlighted ? 'ring-2 ring-inset ring-teal-600/75 bg-teal-50/45 dark:bg-teal-950/30' : ''
        } ${compact ? 'px-4 py-3.5' : 'px-4 py-4 sm:px-5 sm:py-5'}`}
      >
        {(isCritical || isOfficial || post.pinned) && (
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-2 text-xs dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-1.5">
              {isCritical ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
                  <span className="font-semibold text-red-700 dark:text-red-400">
                    Critical Alert
                  </span>
                </>
              ) : isDevelopmentUpdate ? (
                <>
                  <Hammer className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                  <span className="font-semibold text-teal-800 dark:text-teal-300">
                    Official Development Update
                  </span>
                </>
              ) : isOfficial ? (
                <>
                  <Megaphone className="h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                  <span className="font-semibold text-teal-800 dark:text-teal-300">
                    Official Announcement
                  </span>
                </>
              ) : (
                <span className="font-semibold text-teal-700 dark:text-teal-400">
                  Pinned Highlight
                </span>
              )}
              {(isCritical || isOfficial) && post.authorVerified && (
                <span className="inline-flex items-center gap-1 rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Verified Official</span>
                </span>
              )}
              {post.authorRole && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">{post.authorRole}</span>
                </>
              )}
            </div>

            {post.pinned && (
              <span className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400">
                <Pin className="h-3 w-3" />
                <span>Pinned</span>
              </span>
            )}
          </div>
        )}

        <div className="flex items-start gap-3">
          <Avatar name={post.authorName} src={post.authorAvatarUrl} size="md" />

          <div className="min-w-0 flex-1">
            {/* Primary Author Line + Author/Moderator Actions */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[14px] leading-snug">
                <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  {post.authorName}
                </span>
                {post.authorVerified && (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
                    aria-label="Verified civic account"
                  />
                )}
                <span className="text-[13px] text-slate-500 dark:text-slate-400">
                  @{post.authorHandle}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <time className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  {post.timestamp}
                </time>
                {isEdited && (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    (Edited)
                  </span>
                )}
              </div>

              {(canEdit || canDelete || isAuthority) && (
                <div className="flex shrink-0 items-center gap-1">
                  {isAuthority && (
                    <button
                      type="button"
                      onClick={() => void togglePinPost(post.id)}
                      title={post.pinned ? 'Unpin announcement' : 'Pin announcement'}
                      aria-label={post.pinned ? 'Unpin announcement' : 'Pin announcement'}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        post.pinned
                          ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400'
                          : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => (isEditing ? setIsEditing(false) : openEditMode())}
                      title={isEditing ? 'Cancel edit' : 'Edit post'}
                      aria-label={isEditing ? 'Cancel editing post' : 'Edit post'}
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        isEditing
                          ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400'
                          : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteOpen((v) => !v);
                        setIsEditing(false);
                      }}
                      title="Delete post"
                      aria-label="Delete post"
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        confirmDeleteOpen
                          ? 'bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                          : 'text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400'
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Category & Locality Meta Line */}
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              {!isCritical && !isOfficial && (
                <>
                  <span
                    className={
                      post.category === PostCategory.CommunityUpdate
                        ? 'font-medium text-emerald-700 dark:text-emerald-400'
                        : 'font-medium text-slate-600 dark:text-slate-400'
                    }
                  >
                    {post.category}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0 text-teal-700 dark:text-teal-400" />
                <span>{post.locationTag || `${activeLocality.name} · ${activeLocality.wardCode}`}</span>
              </span>
            </div>

            {confirmDeleteOpen && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/80 px-3.5 py-2.5 text-xs dark:border-red-900/60 dark:bg-red-950/40">
                <span className="font-medium text-red-800 dark:text-red-200">
                  Permanently delete this post from {activeLocality.name}?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingPost}
                    onClick={() => void handleConfirmDeletePost()}
                    className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {deletingPost ? 'Deleting...' : 'Confirm Delete'}
                  </button>
                </div>
              </div>
            )}

            {isEditing ? (
              <form
                onSubmit={(e) => void handleSaveEdit(e)}
                className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Category:
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as PostCategory)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {editableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <textarea
                  rows={3}
                  maxLength={1000}
                  required
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />

                <input
                  type="text"
                  maxLength={120}
                  value={editLocationTag}
                  onChange={(e) => setEditLocationTag(e.target.value)}
                  placeholder="Location intersection or landmark (optional)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />

                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Topic tags
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {Object.values(CommunityTopic).map((topic) => {
                      const active = editTopicTags.some(
                        (t) => t.toLowerCase() === topic.toLowerCase()
                      );
                      return (
                        <button
                          key={topic}
                          type="button"
                          onClick={() => toggleEditTag(topic)}
                          className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                            active
                              ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                          }`}
                        >
                          #{topic}
                        </button>
                      );
                    })}
                    {editTopicTags
                      .filter(
                        (tag) =>
                          !Object.values(CommunityTopic).some(
                            (ct) => ct.toLowerCase() === tag.toLowerCase()
                          )
                      )
                      .map((custom) => (
                        <button
                          key={custom}
                          type="button"
                          onClick={() => toggleEditTag(custom)}
                          className="inline-flex items-center gap-1 rounded-md border border-teal-700 bg-teal-700 px-2 py-0.5 text-xs font-medium text-white dark:border-teal-500 dark:bg-teal-600"
                        >
                          <span>#{custom}</span>
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      value={editCustomTag}
                      onChange={(e) => setEditCustomTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (editCustomTag.trim()) {
                            toggleEditTag(editCustomTag);
                            setEditCustomTag('');
                          }
                        }
                      }}
                      placeholder="Add custom tag..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (editCustomTag.trim()) {
                          toggleEditTag(editCustomTag);
                          setEditCustomTag('');
                        }
                      }}
                      disabled={!editCustomTag.trim()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                {editImageUrl && (
                  <div className="relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                    <ResilientImage
                      src={editImageUrl}
                      alt={editImageAlt || 'Post attachment'}
                      className="max-h-44 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditImageUrl(null);
                        setEditImageAlt(null);
                      }}
                      className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1 text-white hover:bg-slate-900"
                      aria-label="Remove post image"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div>
                    <input
                      ref={editFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleEditImageUpload(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingEditImage}
                      onClick={() => editFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>
                        {uploadingEditImage
                          ? 'Uploading...'
                          : editImageUrl
                            ? 'Replace Photo'
                            : 'Add Photo'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!editContent.trim() || uploadingEditImage || savingEdit}
                      className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
                    >
                      {savingEdit ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <>
                {/* Post Body */}
                <p className="mt-2.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
                  {post.content}
                </p>

                {post.topicTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                    {post.topicTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => openExploreWithQuery(tag)}
                        className="text-xs font-medium text-teal-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-teal-400"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* Rich Image Preview */}
                {post.imageUrl && (
                  <div className="group relative mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setImagePreviewOpen(true)}
                      aria-label="Expand image preview"
                      className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                    >
                      <ResilientImage
                        src={post.imageUrl}
                        alt={post.imageAlt || `Attachment shared by ${post.authorName}`}
                        className="max-h-88 w-full object-cover transition-transform duration-200 group-hover:scale-[1.01]"
                      />
                      <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-lg bg-slate-900/70 px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Maximize2 className="h-3 w-3" />
                        <span>View</span>
                      </span>
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Twitter-inspired Action Bar */}
            <div className="mt-3 flex items-center justify-between pt-0.5 sm:max-w-[440px]">
              <button
                type="button"
                onClick={() => setCommentsOpen((prev) => !prev)}
                aria-expanded={commentsOpen}
                aria-label={`Comments (${displayCommentsCount})`}
                className="group inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-400 dark:hover:text-teal-400"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-teal-50 dark:group-hover:bg-teal-950/60">
                  <MessageCircle className="h-[17px] w-[17px]" />
                </span>
                <span className="tabular-nums">{displayCommentsCount}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleLikePost(post.id)}
                aria-pressed={post.likedByMe}
                aria-label={`Like (${post.likes})`}
                className={`group inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  post.likedByMe
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400'
                }`}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                    post.likedByMe
                      ? 'bg-rose-50 dark:bg-rose-950/40'
                      : 'group-hover:bg-rose-50 dark:group-hover:bg-rose-950/40'
                  }`}
                >
                  <Heart className={`h-[17px] w-[17px] ${post.likedByMe ? 'fill-current' : ''}`} />
                </span>
                <span className="tabular-nums">{post.likes}</span>
              </button>

              <button
                type="button"
                onClick={() => void sharePost(post.id)}
                aria-label={`Share (${post.shares})`}
                className="group inline-flex min-h-[36px] items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-400 dark:hover:text-emerald-400"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full transition-colors group-hover:bg-emerald-50 dark:group-hover:bg-emerald-950/50">
                  <Repeat2 className="h-[17px] w-[17px]" />
                </span>
                <span className="tabular-nums">{post.shares}</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void toggleBookmarkPost(post.id)}
                  aria-pressed={post.bookmarkedByMe}
                  aria-label={`Bookmark (${post.bookmarks})`}
                  className={`group inline-flex min-h-[36px] items-center gap-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    post.bookmarkedByMe
                      ? 'text-teal-700 dark:text-teal-400'
                      : 'text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-400'
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                      post.bookmarkedByMe
                        ? 'bg-teal-50 dark:bg-teal-950/50'
                        : 'group-hover:bg-teal-50 dark:group-hover:bg-teal-950/50'
                    }`}
                  >
                    <Bookmark
                      className={`h-[17px] w-[17px] ${post.bookmarkedByMe ? 'fill-current' : ''}`}
                    />
                  </span>
                  <span className="tabular-nums">{post.bookmarks}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void sharePost(post.id)}
                  aria-label="Copy post link"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <Share className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={reported}
                  onClick={() => {
                    setReported(true);
                    void submitReport({
                      targetType: 'post',
                      targetId: post.id,
                      reason: 'Community review requested',
                    });
                  }}
                  aria-label="Report post for moderation"
                  title={reported ? 'Reported' : 'Report post'}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    reported
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Inline Reply Thread */}
            {commentsOpen && (
              <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                {post.comments.length > 0 ? (
                  <ul className="space-y-3">
                    {post.comments.map((comment) => {
                      const canDeleteComment = comment.authorId === user.id || isAdmin;
                      const isCommentHighlighted = highlightedCommentId === comment.id;
                      return (
                        <li
                          key={comment.id}
                          id={`comment-${comment.id}`}
                          className={`flex items-start gap-2.5 rounded-lg p-1.5 -mx-1.5 text-sm transition-colors ${
                            isCommentHighlighted
                              ? 'bg-teal-50 ring-1 ring-teal-500/60 dark:bg-teal-950/40'
                              : ''
                          }`}
                        >
                          <Avatar
                            name={comment.authorName}
                            src={comment.authorAvatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">
                                  {comment.authorName}
                                </span>
                                {comment.authorVerified && (
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400"
                                    aria-label="Verified civic official"
                                  />
                                )}
                                {comment.authorRole && (
                                  <span className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                                    {comment.authorRole}
                                  </span>
                                )}
                                <span className="text-slate-500 dark:text-slate-400">
                                  @{comment.authorHandle}
                                </span>
                                <span
                                  aria-hidden="true"
                                  className="text-slate-300 dark:text-slate-700"
                                >
                                  ·
                                </span>
                                <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                                  {comment.timestamp}
                                </span>
                              </div>

                              <div className="flex items-center gap-1">
                                {comment.authorId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReplyToComment({
                                        commentId: comment.id,
                                        authorId: comment.authorId!,
                                        authorName: comment.authorName,
                                        authorHandle: comment.authorHandle,
                                      });
                                      window.setTimeout(() => replyInputRef.current?.focus(), 40);
                                    }}
                                    aria-label={`Reply to ${comment.authorName}`}
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
                                  >
                                    <CornerDownRight className="h-3 w-3" />
                                    <span>Reply</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={Boolean(reportedComments[comment.id])}
                                  onClick={() => {
                                    setReportedComments((prev) => ({
                                      ...prev,
                                      [comment.id]: true,
                                    }));
                                    void submitReport({
                                      targetType: 'comment',
                                      targetId: comment.id,
                                      reason: 'Inappropriate comment',
                                      details: `Comment on post by ${post.authorName}: "${comment.content.slice(0, 140)}"`,
                                    });
                                  }}
                                  aria-label={`Report comment by ${comment.authorName}`}
                                  title={
                                    reportedComments[comment.id] ? 'Reported' : 'Report comment'
                                  }
                                  className={`rounded p-1 transition-colors ${
                                    reportedComments[comment.id]
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                                  }`}
                                >
                                  <Flag className="h-3 w-3" />
                                </button>
                                {canDeleteComment && (
                                  <button
                                    type="button"
                                    onClick={() => void deleteCommentFromPost(post.id, comment.id)}
                                    aria-label="Delete comment"
                                    title="Delete comment"
                                    className="rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            {comment.replyToAuthorName && (
                              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                                <CornerDownRight className="h-3 w-3" />
                                <span>Replying to {comment.replyToAuthorName}</span>
                              </p>
                            )}
                            <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-300">
                              {comment.content}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No replies yet. Start the neighbour conversation below.
                  </p>
                )}

                {replyToComment && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-300">
                    <span className="inline-flex items-center gap-1.5">
                      <CornerDownRight className="h-3.5 w-3.5" />
                      <span>
                        Replying to <span className="font-semibold">@{replyToComment.authorHandle}</span>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setReplyToComment(null)}
                      aria-label="Cancel comment reply"
                      className="rounded p-0.5 text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <form onSubmit={(e) => void handleReplySubmit(e)} className="mt-3 flex items-center gap-2">
                  <Avatar name={user.name} src={user.avatarUrl} size="sm" />
                  <input
                    ref={replyInputRef}
                    type="text"
                    maxLength={500}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      replyToComment
                        ? `Reply to @${replyToComment.authorHandle}...`
                        : 'Write a helpful neighbour reply...'
                    }
                    aria-label="Reply to post"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-500"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim() || submittingReply}
                    className="shrink-0 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    {submittingReply ? 'Posting...' : 'Reply'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </article>

      {imagePreviewOpen && post.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expanded photo preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4"
          onClick={() => setImagePreviewOpen(false)}
        >
          <div
            className="relative max-w-3xl overflow-hidden rounded-2xl bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setImagePreviewOpen(false)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 z-10 rounded-full bg-slate-950/75 p-2 text-white hover:bg-slate-950"
            >
              <X className="h-5 w-5" />
            </button>
            <ResilientImage
              src={post.imageUrl}
              alt={post.imageAlt || `Attachment shared by ${post.authorName}`}
              className="max-h-[80vh] w-full object-contain"
            />
            {post.imageAlt && (
              <div className="border-t border-slate-800 px-4 py-3 text-xs text-slate-300">
                <span className="font-semibold text-white">{post.authorName}</span> · {post.imageAlt}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
