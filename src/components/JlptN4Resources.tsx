import React from 'react';
import { ExternalLink } from 'lucide-react';
import catalog from '../data/jlptN4Resources.json';
import './jlptResources.css';

export function JlptN4Resources({ mode, category = 'ALL', query = '' }: { mode: 'reading' | 'exam'; category?: string; query?: string }) {
  const resources = catalog.resources.filter(resource => resource[mode]
    && (category === 'ALL' || (category === 'official_past' ? resource.kind === 'official' : category === 'mock_daily' && resource.kind !== 'official'))
    && (!query.trim() || `${resource.title} ${resource.description}`.toLocaleLowerCase('vi').includes(query.trim().toLocaleLowerCase('vi'))));
  if (!resources.length) return null;
  return <details className="jlpt-resource-section">
    <summary>{mode === 'reading' ? 'Đọc thêm từ các nguồn N4' : 'Thêm nguồn đề N4 và thi thử'} <span>{resources.length} nguồn</span></summary>
    <p>Chọn một nguồn để mở ở tab mới. Các đề trên trang nguồn được làm và lưu kết quả tại nguồn đó.</p>
    <ul className="jlpt-resource-grid">{resources.map(resource => <li key={resource.id}>
      <span className="jlpt-resource-kind">{resource.kind === 'official' ? 'Chính thức' : resource.kind === 'mock' ? 'Thi thử' : 'Luyện theo phần'}</span>
      <h3><a href={resource.url} target="_blank" rel="noopener noreferrer">{resource.title} <ExternalLink size={13} aria-label="Mở tab mới" /></a></h3>
      <small>{resource.format}</small><p>{resource.description}</p><p className="jlpt-resource-access">{resource.access}</p>
    </li>)}</ul>
  </details>;
}
