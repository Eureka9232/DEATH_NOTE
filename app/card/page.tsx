"use client";
import { useEffect, useRef } from "react";
import Link from 'next/link';
import './viewer.css';
import mount from "./viewer";

export default function CardPage() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => mount(root.current), []);
  return <div ref={root} className="id-view" lang="ru">
    <div className="id-head">
      <Link href="/" aria-label="На главную" title="На главную"><svg viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg></Link>
      <span role="img" aria-label="Death Note"/>
      <button data-action="full" aria-label="На весь экран" title="На весь экран"><svg viewBox="0 0 24 24"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg></button>
    </div>
    <div className="id-stage">
      <button className="id-model" aria-label="Перевернуть карточку Ягами Лайта"><i/><i/></button>
    </div>
    <div className="id-foot">
      <h1>Light Yagami</h1>
      <div className="id-tools">
        <button data-action="zoom" aria-label="Увеличить" title="Увеличить"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M6.5 10h7M10 6.5v7"/></svg></button>
        <button data-action="flip"><svg viewBox="0 0 24 24"><path d="M6 4h12v5M6 9V4m0 12v4h12v-4M3 10c-6 7 24 7 18 0m-4 0 4-1 1 4"/></svg>Перевернуть</button>
        <button data-action="reset" aria-label="Сбросить вид" title="Сбросить вид"><svg viewBox="0 0 24 24"><path d="M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6"/></svg></button>
      </div>
      <p>Потяните, чтобы вращать · Нажмите для переворота</p>
    </div>
  </div>;
}
