import type { DocumentView } from '../model/DocumentView.js';

/**
 * 文档生命周期的观察者（Observer）。插件借此得知"当前文档换了 / 刚保存过"，
 * 例如 modified-star 标签据此记录"上次保存时的内容"。只读：拿到的是 DocumentView。
 */
export interface DocumentListener {
  /** `init` 或 `read` 成功之后：当前文档换成了 document。 */
  documentOpened(document: DocumentView): void;
  /** `save` 成功之后。 */
  documentSaved(document: DocumentView): void;
}
