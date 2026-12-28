import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { adminTokenStorage, API_BASE_URL } from '../services/api';

interface ImageUploadFieldProps {
  label?: string;
  value: string;
  onChange: (url: string) => void;
  folder?: string;
  placeholder?: string;
}

export function ImageUploadField({
  label = 'Image',
  value,
  onChange,
  folder = 'catalog',
  placeholder = 'Upload image from computer or paste URL',
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('folder', folder);

      const token = await adminTokenStorage.getAccessToken();
      const res = await fetch(`${API_BASE_URL}/uploads`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      const json = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: { url?: string; signedDownloadPath?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.message || 'Upload failed');
      }
      const rawUrl = json.data.url || json.data.signedDownloadPath || '';
      const resolvedUrl =
        rawUrl && !/^https?:\/\//i.test(rawUrl)
          ? `${API_BASE_URL.replace(/\/api\/v1$/, '')}${rawUrl}`
          : rawUrl;
      onChange(resolvedUrl);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      {label && <label className="block text-[11px] font-bold text-slate-600">{label}</label>}
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFile(e)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#CBEAD9] bg-[#EAFBF1] px-3 py-2 text-xs font-bold text-[#064E3B] hover:bg-[#D7F5E5] disabled:opacity-50"
        >
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          {uploading ? 'Uploading...' : 'Upload Image'}
        </button>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-w-[180px] flex-1 rounded-xl border border-[#DCE6E2] px-3 py-2 text-xs"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            title="Remove image"
            className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {err && <p className="text-[11px] font-semibold text-rose-600">{err}</p>}
      {value ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#E2EAE6] bg-[#F8FBF9] p-2">
          <img
            src={value}
            alt="Preview"
            className="h-12 w-12 rounded-lg border border-slate-200 object-cover bg-white"
          />
          <span className="truncate text-[11px] text-slate-500">{value}</span>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <ImageIcon className="h-3.5 w-3.5" /> No image uploaded yet
        </div>
      )}
    </div>
  );
}
