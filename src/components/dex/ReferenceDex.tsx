import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { MAX_INPUT_LENGTH } from '../../utils/securityUtils';
import Modal from '../base/Modal';
import Loader from '../shared/Loader';
import './ReferenceDex.css';

const PAGE_SIZE = 50;
const normalize = (text: string) => text.toLowerCase().replace(/-/g, ' ');

export interface DexProps {
  onClose: () => void;
  initialSearch?: string;
}

interface ReferenceDexProps<T> extends DexProps {
  title: string;
  noun: string;
  placeholder?: string;
  query: UseQueryResult<T[]>;
  fields: (entry: T) => string[];
  children: (entries: T[]) => ReactNode;
}

export default function ReferenceDex<T>({
  onClose,
  initialSearch = '',
  title,
  noun,
  placeholder,
  query,
  fields,
  children,
}: ReferenceDexProps<T>) {
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const results = useRef<HTMLDivElement>(null);
  const resultsId = useId();
  const matches = useMemo(() => {
    const term = normalize(search.trim());
    const entries = query.data ?? [];
    return term
      ? entries.filter((entry) => fields(entry).some((field) => normalize(field).includes(term)))
      : entries;
  }, [query.data, fields, search]);

  const last = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  // A background refresh can shorten the current set without a search edit.
  if (page > last) setPage(last);
  const start = (page - 1) * PAGE_SIZE;
  const entries = matches.slice(start, start + PAGE_SIZE);
  const loading = query.isLoading || (query.isFetching && query.isError);

  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0;
  }, [page, search]);

  function changePage(next: number) {
    setPage(next);
    results.current?.focus();
  }

  return (
    <Modal isOpen onClose={onClose} title={title} size="xl" className="reference-dex">
      <input
        aria-label={`Search ${noun}`}
        placeholder={placeholder ?? `Search ${noun}...`}
        value={search}
        onChange={(event) => {
          if (event.target.value.length <= MAX_INPUT_LENGTH) {
            setSearch(event.target.value);
            setPage(1);
          }
        }}
        maxLength={MAX_INPUT_LENGTH}
      />
      {loading ? (
        <Loader message={`Loading ${noun[0].toUpperCase() + noun.slice(1)}...`} />
      ) : query.isError ? (
        <div role="alert" className="grid justify-items-center gap-3 py-6">
          Unable to load {noun}. Please try again.
          <button
            type="button"
            className="rounded-lg bg-red-600 px-4 py-2 text-white"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm tabular-nums">
            <p role="status" aria-atomic="true">
              <strong>
                {matches.length ? `${start + 1}–${start + entries.length} of ` : ''}
                {matches.length}
              </strong>{' '}
              {noun}
            </p>
            {last > 1 && (
              <nav aria-label={`${title} pagination`}>
                <button
                  type="button"
                  aria-controls={resultsId}
                  disabled={page === 1}
                  onClick={() => changePage(1)}
                >
                  First
                </button>
                <button
                  type="button"
                  aria-controls={resultsId}
                  disabled={page === 1}
                  onClick={() => changePage(page - 1)}
                >
                  Previous
                </button>
                <span aria-current="page" className="px-2">
                  Page {page} of {last}
                </span>
                <button
                  type="button"
                  aria-controls={resultsId}
                  disabled={page === last}
                  onClick={() => changePage(page + 1)}
                >
                  Next
                </button>
                <button
                  type="button"
                  aria-controls={resultsId}
                  disabled={page === last}
                  onClick={() => changePage(last)}
                >
                  Last
                </button>
              </nav>
            )}
          </div>
          <div
            id={resultsId}
            ref={results}
            role="region"
            aria-label={`${title} results, page ${page} of ${last}`}
            tabIndex={0}
            className="overflow-auto overscroll-contain scrollbar-thin"
          >
            {entries.length ? (
              children(entries)
            ) : (
              <p className="py-10 text-center">No {noun} found.</p>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
