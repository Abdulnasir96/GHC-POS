"use client";
import { useEffect, useState } from "react";

export default function Greeting() {
  const [text, setText] = useState("Selamat datang");
  useEffect(() => {
    const h = new Date().getHours();
    setText(h < 4 ? "Selamat malam" : h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam");
  }, []);
  return <p className="text-xs text-slate-500">{text}</p>;
}
