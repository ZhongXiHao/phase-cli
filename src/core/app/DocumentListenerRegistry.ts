import type { DocumentView } from '../model/DocumentView.js';
import type { DocumentListener } from './DocumentListener.js';

/** 已注册的文档监听者，按注册顺序通知。 */
export class DocumentListenerRegistry {
  private readonly listeners: DocumentListener[] = [];

  add(listener: DocumentListener): void {
    this.listeners.push(listener);
  }

  opened(document: DocumentView): void {
    for (const listener of this.listeners) {
      listener.documentOpened(document);
    }
  }

  saved(document: DocumentView): void {
    for (const listener of this.listeners) {
      listener.documentSaved(document);
    }
  }
}
