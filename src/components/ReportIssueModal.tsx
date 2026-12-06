import React, { useRef, useState } from 'react';
import { Crosshair, ImagePlus, X } from 'lucide-react';
import { IssueCategory, IssueCoordinates } from '../types/community';
import { useNeighbourhood } from '../context/NeighbourhoodContext';
import { uploadCommunityImage } from '../services/firestoreService';
import { ResilientImage } from './ResilientImage';

export const ReportIssueModal: React.FC = () => {
  const { issueModalOpen, setIssueModalOpen, createCivicIssue, activeLocality, user, showToast } =
    useNeighbourhood();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<IssueCategory>(IssueCategory.RoadDamageAndPotholes);
  const [location, setLocation] = useState('');
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [locating, setLocating] = useState(false);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!issueModalOpen) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadCommunityImage(user.id, file);
      setImageUrl(url);
      showToast('Issue photo uploaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload photo');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setUploading(false);
    }
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(6));
        setLngInput(pos.coords.longitude.toFixed(6));
        setLocating(false);
        showToast('Coordinates captured');
      },
      () => {
        setLocating(false);
        showToast('Unable to read GPS location — you can enter coordinates manually');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const parseCoordinates = (): IssueCoordinates | undefined | 'invalid' => {
    const rawLat = latInput.trim();
    const rawLng = lngInput.trim();
    if (!rawLat && !rawLng) return undefined;
    if (!rawLat || !rawLng) return 'invalid';
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return 'invalid';
    }
    return { lat, lng };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading || submitting) return;
    if (title.trim().length < 3 || location.trim().length < 2 || description.trim().length < 3) {
      showToast('Please provide a clear title, location, and description');
      return;
    }
    const parsedCoords = parseCoordinates();
    if (parsedCoords === 'invalid') {
      showToast('Enter both valid latitude (-90 to 90) and longitude (-180 to 180), or leave both blank');
      return;
    }

    setSubmitting(true);
    try {
      await createCivicIssue({
        title,
        category,
        location,
        coordinates: parsedCoords,
        description,
        imageUrl,
      });
      setTitle('');
      setLocation('');
      setLatInput('');
      setLngInput('');
      setDescription('');
      setImageUrl(undefined);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setIssueModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-issue-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={() => setIssueModalOpen(false)}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h2
              id="report-issue-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              Report a Civic Issue
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Logging directly to {activeLocality.name} ({activeLocality.wardCode})
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIssueModalOpen(false)}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="issue-title"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Issue Title
            </label>
            <input
              id="issue-title"
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Flickering streetlight outside Oakwood Library"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="issue-category"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Category
              </label>
              <select
                id="issue-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as IssueCategory)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {Object.values(IssueCategory).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="issue-location"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Location / Address
              </label>
              <input
                id="issue-location"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. 12th Ave & Pine St"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Map Coordinates (optional)
              </span>
              <button
                type="button"
                disabled={locating}
                onClick={handleUseCurrentGps}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline disabled:opacity-50 dark:text-teal-400"
              >
                <Crosshair className="h-3.5 w-3.5" />
                <span>{locating ? 'Locating...' : 'Use current GPS'}</span>
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <input
                type="number"
                step="any"
                min={-90}
                max={90}
                value={latInput}
                onChange={(e) => setLatInput(e.target.value)}
                placeholder="Latitude (e.g. 45.5231)"
                aria-label="Latitude"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="number"
                step="any"
                min={-180}
                max={180}
                value={lngInput}
                onChange={(e) => setLngInput(e.target.value)}
                placeholder="Longitude (e.g. -122.6765)"
                aria-label="Longitude"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="issue-description"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Detailed Description
            </label>
            <textarea
              id="issue-description"
              rows={3}
              required
              minLength={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe visibility, safety impact, or exact landmark..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handlePhotoChange(e)}
              className="hidden"
              aria-label="Attach issue photo"
            />
            {imageUrl ? (
              <div className="relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                <ResilientImage src={imageUrl} alt="Issue preview" className="max-h-40 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setImageUrl(undefined);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Remove issue photo"
                  className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1 text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{uploading ? 'Uploading photo...' : 'Upload photograph (optional)'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIssueModalOpen(false)}
              className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || submitting}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
