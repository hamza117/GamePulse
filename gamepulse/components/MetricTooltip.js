'use client';
import { useState } from 'react';
import { Info } from 'lucide-react';
import styles from './MetricTooltip.module.css';

export default function MetricTooltip({ title, text, children }) {
  const [show, setShow] = useState(false);

  return (
    <div 
      className={styles.tooltipWrapper}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children || <span>{title}</span>}
      <Info size={14} className={styles.infoIcon} />
      
      {show && (
        <div className={styles.tooltipBox}>
          {text}
        </div>
      )}
    </div>
  );
}
