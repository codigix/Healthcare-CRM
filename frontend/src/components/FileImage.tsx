"use client";

import React from 'react';
import { useFile } from '@/data/files';

/** An <img> of a stored file, which is loaded only when the picture is shown. */
export default function FileImage({ src, alt = '', ...rest }: React.ImgHTMLAttributes<HTMLImageElement> & { src: string }) {
  const { data } = useFile(src);
  return data ? <img src={data} alt={alt} {...rest} /> : <span className={rest.className} style={{ display: 'inline-block', background: '#e5e9ee', ...rest.style }} />;
}
