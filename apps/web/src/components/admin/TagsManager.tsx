"use client";

import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createTagAction, deleteTagAction, updateTagAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { slugify } from "@/lib/money";
import type { AdminTag } from "@/types/product";

interface TagsManagerProps {
  initialTags: AdminTag[];
}

export function TagsManager({ initialTags }: TagsManagerProps) {
  const router = useRouter();
  const [tags, setTags] = useState(initialTags);
  const [newName, setNewName] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [creating, setCreating] = useState(false);

  const [drafts, setDrafts] = useState<
    Record<string, { name: string; slug: string; active: boolean }>
  >(() =>
    Object.fromEntries(
      initialTags.map((tag) => [tag.id, { name: tag.name, slug: tag.slug, active: tag.active }]),
    ),
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setCreating(true);

    const trimmedSlug = newSlug.trim();
    const result = await createTagAction({
      name: newName.trim(),
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      active: true,
    });
    setCreating(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setTags((current) =>
      [...current, result.data].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    );
    setDrafts((prev) => ({
      ...prev,
      [result.data.id]: {
        name: result.data.name,
        slug: result.data.slug,
        active: result.data.active,
      },
    }));
    setNewName("");
    setNewSlug("");
    setMessage(`Tag "${result.data.name}" criada.`);
    router.refresh();
  }

  async function handleUpdate(id: string) {
    const draft = drafts[id];
    if (!draft) return;
    setError(null);
    setMessage(null);
    setBusyId(id);

    const result = await updateTagAction(id, {
      name: draft.name.trim(),
      slug: draft.slug.trim(),
      active: draft.active,
    });
    setBusyId(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setTags((current) => current.map((tag) => (tag.id === id ? result.data : tag)));
    setMessage(`Tag "${result.data.name}" atualizada.`);
    router.refresh();
  }

  async function handleDelete(id: string, name: string) {
    const confirmed = window.confirm(`Remover a tag "${name}"?`);
    if (!confirmed) return;

    setError(null);
    setMessage(null);
    setBusyId(id);
    const result = await deleteTagAction(id);
    setBusyId(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    setTags((current) => current.map((tag) => (tag.id === id ? result.data : tag)));
    setMessage(`Tag "${name}" removida.`);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-4 rounded-xl border border-dea-line bg-dea-cream p-4 shadow-sm sm:flex-row sm:items-end sm:p-6"
      >
        <label className="flex flex-1 flex-col gap-1 text-sm font-semibold text-dea-ink">
          Nova tag *
          <input
            type="text"
            required
            minLength={2}
            maxLength={80}
            value={newName}
            onChange={(event) => {
              setNewName(event.target.value);
              setNewSlug(slugify(event.target.value));
            }}
            placeholder="Ex.: Moletons"
            className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        <label className="flex flex-1 flex-col gap-1 text-sm font-semibold text-dea-ink">
          Endereço na URL
          <input
            type="text"
            maxLength={120}
            value={newSlug}
            onChange={(event) => setNewSlug(event.target.value)}
            placeholder="moletons"
            className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 font-normal outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
          />
        </label>

        <Button type="submit" disabled={creating}>
          {creating ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Plus aria-hidden="true" />
          )}
          Criar tag
        </Button>
      </form>

      {error && (
        <p role="alert" className="text-sm font-semibold text-dea-heart">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm font-semibold text-dea-good">
          {message}
        </p>
      )}

      {tags.length === 0 ? (
        <p className="text-sm text-dea-muted">Nenhuma tag cadastrada ainda.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {tags.map((tag) => {
            const draft = drafts[tag.id] ?? { name: tag.name, slug: tag.slug, active: tag.active };
            const isDeleted = tag.deletedAt !== null;
            const busy = busyId === tag.id;
            return (
              <li
                key={tag.id}
                className="flex flex-col gap-3 rounded-xl border border-dea-line bg-dea-cream p-4 sm:flex-row sm:items-end"
              >
                <label className="flex flex-1 flex-col gap-1 text-xs font-semibold text-dea-muted">
                  Nome
                  <input
                    type="text"
                    disabled={isDeleted}
                    value={draft.name}
                    onChange={(event) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [tag.id]: { ...draft, name: event.target.value },
                      }))
                    }
                    className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 text-sm font-normal text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
                  />
                </label>

                <label className="flex flex-1 flex-col gap-1 text-xs font-semibold text-dea-muted">
                  Endereço na URL
                  <input
                    type="text"
                    disabled={isDeleted}
                    value={draft.slug}
                    onChange={(event) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [tag.id]: { ...draft, slug: event.target.value },
                      }))
                    }
                    className="min-h-11 rounded-lg border border-dea-line bg-dea-paper px-3 text-sm font-normal text-dea-ink outline-none focus-visible:border-dea-blue focus-visible:ring-3 focus-visible:ring-dea-blue/30"
                  />
                </label>

                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-dea-ink">
                  <input
                    type="checkbox"
                    disabled={isDeleted}
                    checked={draft.active}
                    onChange={(event) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [tag.id]: { ...draft, active: event.target.checked },
                      }))
                    }
                    className="size-4 accent-dea-blue"
                  />
                  Ativa
                </label>

                {isDeleted ? (
                  <span className="min-h-11 content-center text-xs font-semibold text-dea-heart">
                    Removida
                  </span>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => handleUpdate(tag.id)}
                    >
                      <Save aria-hidden="true" />
                      Salvar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-dea-heart"
                      disabled={busy}
                      onClick={() => handleDelete(tag.id, tag.name)}
                      aria-label={`Remover tag ${tag.name}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
