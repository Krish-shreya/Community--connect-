import React, { useEffect, useRef, useState } from 'react';
import { Flag, Hash, ImagePlus, Lock, MapPin, Plus, X } from 'lucide-react';
import { CommunityTopic, PostCategory } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { uploadCommunityImage } from '../services/firestoreService';
import { Avatar } from './Avatar';
import { ResilientImage } from './ResilientImage';

const ALL_CATEGORIES: PostCategory[] = [
  PostCategory.CommunityUpdate,
  PostCategory.Discussion,
  PostCategory.OfficialAnnouncement,
  PostCategory.CriticalAlert,
];

const MAX_CHARS = 600;

interface PostComposerProps {
  defaultTopics?: string[];
}

export const PostComposer: React.FC<PostComposerProps> = ({ defaultTopics = [] }) => {
  const {
    user,
    isAuthority,
    activeLocality,
    createPost,
    composerOpenRequest,
    setIssueModalOpen,
    showToast,
  } = useNeighbourhood();
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<PostCategory>(PostCategory.CommunityUpdate);
  const [locationTag, setLocationTag] = useState('');
  const [showLocationInput, setShowLocationInput] = useState(false);
  const [showTopicPicker, setShowTopicPicker] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<string[]>(defaultTopics);
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [imageAlt, setImageAlt] = useState<string>('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (composerOpenRequest > 0) {
      textareaRef.current?.focus();
    }
  }, [composerOpenRequest]);

  const toggleTopicTag = (tag: string) => {
    const clean = tag.replace(/^#/, '').trim().slice(0, 40);
    if (!clean) return;
    setSelectedTopics((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === clean.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== clean.toLowerCase());
      }
      if (prev.length >= 10) {
        showToast('Up to 10 topic tags allowed per post');
        return prev;
      }
      return [...prev, clean];
    });
  };

  const handleAddCustomTopic = () => {
    const clean = customTopicInput.replace(/^#/, '').trim().slice(0, 40);
    if (!clean) return;
    if (!selectedTopics.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      if (selectedTopics.length >= 10) {
        showToast('Up to 10 topic tags allowed per post');
        return;
      }
      setSelectedTopics((prev) => [...prev, clean]);
    }
    setCustomTopicInput('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploadedUrl = await uploadCommunityImage(user.id, file);
      setImageUrl(uploadedUrl);
      setImageAlt(file.name);
      showToast('Photo uploaded to Neighbourhood Storage');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload photo');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || uploadingImage || submitting) return;
    setSubmitting(true);
    try {
      await createPost({
        category,
        content,
        locationTag: locationTag.trim() || undefined,
        imageUrl,
        imageAlt: imageAlt || undefined,
        topicTags: selectedTopics,
      });
      setContent('');
      setLocationTag('');
      setShowLocationInput(false);
      setShowTopicPicker(false);
      setSelectedTopics([]);
      setCustomTopicInput('');
      setImageUrl(undefined);
      setImageAlt('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } finally {
      setSubmitting(false);
    }
  };

  const remaining = MAX_CHARS - content.length;

  return (
    <form
      onSubmit={handleSubmit}
      className="border-b border-slate-200 bg-white px-4 py-4 sm:px-5 dark:border-slate-800 dark:bg-slate-950"
    >
      <div className="flex items-start gap-3">
        <Avatar name={user.name} src={user.avatarUrl} size="md" />

        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
            {ALL_CATEGORIES.map((cat) => {
              const restricted =
                !isAuthority &&
                (cat === PostCategory.OfficialAnnouncement || cat === PostCategory.CriticalAlert);
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  disabled={restricted}
                  title={
                    restricted
                      ? 'Official Announcements and Critical Alerts are reserved for verified locality representatives and administrators'
                      : cat
                  }
                  onClick={() => setCategory(cat)}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    restricted
                      ? 'cursor-not-allowed text-slate-400 opacity-65 dark:text-slate-600'
                      : active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {restricted && <Lock className="h-3 w-3 shrink-0" />}
                  <span>{cat}</span>
                </button>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            rows={3}
            maxLength={MAX_CHARS}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={`What's happening in ${activeLocality.name}? Share an update or start a discussion...`}
            aria-label="Share a neighbourhood update"
            className="w-full resize-none border-0 bg-transparent py-1 text-[15px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          {selectedTopics.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {selectedTopics.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800 dark:border-teal-800/60 dark:bg-teal-950/50 dark:text-teal-300"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() => toggleTopicTag(tag)}
                    aria-label={`Remove topic ${tag}`}
                    className="rounded-sm hover:text-teal-950 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {showTopicPicker && (
            <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Optional topic tags
                </p>
                <button
                  type="button"
                  onClick={() => setShowTopicPicker(false)}
                  aria-label="Close topic picker"
                  className="rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.values(CommunityTopic).map((topic) => {
                  const selected = selectedTopics.some(
                    (t) => t.toLowerCase() === topic.toLowerCase()
                  );
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => toggleTopicTag(topic)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      #{topic}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={customTopicInput}
                  onChange={(e) => setCustomTopicInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTopic();
                    }
                  }}
                  placeholder="Add custom tag (e.g. SafeStreets)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTopic}
                  disabled={!customTopicInput.trim()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          )}

          {showLocationInput && (
            <div className="mt-2 flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
              <input
                type="text"
                maxLength={120}
                value={locationTag}
                onChange={(e) => setLocationTag(e.target.value)}
                placeholder="Street intersection or landmark (e.g. Laurel Ave & 9th)"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => {
                  setShowLocationInput(false);
                  setLocationTag('');
                }}
                aria-label="Remove location tag"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {imageUrl && (
            <div className="relative mt-2.5 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              <ResilientImage
                src={imageUrl}
                alt={imageAlt || 'Uploaded preview'}
                className="max-h-56 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImageUrl(undefined);
                  setImageAlt('');
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                aria-label="Remove attached image"
                className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1.5 text-white transition-colors hover:bg-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
            <div className="flex items-center gap-0.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
                aria-label="Attach photo"
              />
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-teal-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{uploadingImage ? 'Uploading...' : 'Photo'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTopicPicker((v) => !v)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showTopicPicker || selectedTopics.length > 0
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400'
                }`}
              >
                <Hash className="h-4 w-4" />
                <span>Topics</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLocationInput((v) => !v)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showLocationInput
                    ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400'
                }`}
              >
                <MapPin className="h-4 w-4" />
                <span>Location</span>
              </button>

              <button
                type="button"
                onClick={() => setIssueModalOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-teal-400"
              >
                <Flag className="h-4 w-4" />
                <span className="hidden sm:inline">Report Issue</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`font-mono-tabular text-xs ${
                  remaining < 40
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {remaining}
              </span>
              <button
                type="submit"
                disabled={!content.trim() || uploadingImage || submitting}
                className="shrink-0 whitespace-nowrap rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
              >
                {submitting ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
};
