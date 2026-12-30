import type { TFile, Vault } from "obsidian";
import type { Day } from "./Stats";
import {
  getCharacterCount,
  getCitationCount,
  getFootnoteCount,
  getPageCountFromWords,
  getSentenceCount,
  getWordCount,
} from "../utils/StatUtils";

export type Totals = Pick<
  Day,
  "totalWords" | "totalCharacters" | "totalSentences" | "totalFootnotes" | "totalCitations" | "totalPages"
>;

interface FileCounts {
  words: number;
  characters: number;
  sentences: number;
  footnotes: number;
  citations: number;
}

interface CacheEntry {
  mtime: number;
  size: number;
  counts: Promise<FileCounts>;
}

/**
 * Sums the counts of every Markdown file in the vault. A file is only read and
 * counted again when its mtime or size has changed since the last time.
 */
export default class VaultTotals {
  private vault: Vault;
  // Obsidian keeps the same TFile across renames, and deleted files are garbage collected.
  private cache: WeakMap<TFile, CacheEntry> = new WeakMap();

  constructor(vault: Vault) {
    this.vault = vault;
  }

  public async calculate(pageWords: number): Promise<Totals> {
    const totals: Totals = {
      totalWords: 0,
      totalCharacters: 0,
      totalSentences: 0,
      totalFootnotes: 0,
      totalCitations: 0,
      totalPages: 0,
    };

    for (const file of this.vault.getMarkdownFiles()) {
      const counts = await this.getCounts(file);
      totals.totalWords += counts.words;
      totals.totalCharacters += counts.characters;
      totals.totalSentences += counts.sentences;
      totals.totalFootnotes += counts.footnotes;
      totals.totalCitations += counts.citations;
      totals.totalPages += getPageCountFromWords(counts.words, pageWords);
    }

    return totals;
  }

  private getCounts(file: TFile): Promise<FileCounts> {
    const { mtime, size } = file.stat;
    const cached = this.cache.get(file);
    if (cached && cached.mtime === mtime && cached.size === size) return cached.counts;

    // Stored before the read finishes, so a change during the read is counted again next time.
    const entry: CacheEntry = { mtime, size, counts: this.countFile(file) };
    this.cache.set(file, entry);
    entry.counts.catch(() => {
      if (this.cache.get(file) === entry) this.cache.delete(file);
    });
    return entry.counts;
  }

  private async countFile(file: TFile): Promise<FileCounts> {
    const text = await this.vault.cachedRead(file);
    return {
      words: getWordCount(text),
      characters: getCharacterCount(text),
      sentences: getSentenceCount(text),
      footnotes: getFootnoteCount(text),
      citations: getCitationCount(text),
    };
  }
}
