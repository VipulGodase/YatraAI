import dam from "./khadakwasla.webp"
import temple from "./dagdusheth.webp"
import img0 from "./Lohagad.webp"
import img1 from "./Visapur_Fort.webp"
import img2 from "./Rajgad_Fort.webp"
import img3 from "./Torna_Fort.webp"
import img4 from "./Purandar_Fort.webp"
import img5 from "./Tikona.webp"
import img6 from "./Tung_Fort.webp"
import img7 from "./Rajmachi.webp"
import img8 from "./Karnala_Fort.webp"
import img10 from "./Karla_Caves.webp"
import img11 from "./Bhaja_Caves.webp"
import img12 from "./Bedse_Caves.webp"
import img13 from "./Pataleshwar.webp"
import img14 from "./Raja_Dinkar_Kelkar_Museum.webp"
import img15 from "./Parvati_Hill.webp"
import img26 from "./Chaturshringi_Temple.webp"
import img30 from "./Jejuri.webp"
import img31 from "./Korigad.webp"
import img38 from "./Matheran.webp"
import img20 from "./Panshet_Dam.webp"
import img9 from "./Shivneri_Fort.webp"

import React from 'react'
import credits from './credits.json'

export const punePhotos = {
  "Khadakwasla Dam": dam,
  "Dagdusheth Halwai Ganpati Temple": temple,
  "Lohagad Fort": img0,
  "Visapur Fort": img1,
  "Rajgad Fort": img2,
  "Torna Fort": img3,
  "Purandar Fort": img4,
  "Tikona Fort": img5,
  "Tung Fort": img6,
  "Rajmachi Fort": img7,
  "Karnala Fort": img8,
  "Karla Caves": img10,
  "Bhaja Caves": img11,
  "Bedse Caves": img12,
  "Pataleshwar Cave Temple": img13,
  "Raja Dinkar Kelkar Museum": img14,
  "Parvati Hill": img15,
  "Chaturshringi Temple": img26,
  "Jejuri": img30,
  "Korigad Fort": img31,
  "Matheran": img38,
  "Panshet Dam": img20,
  "Shivneri Fort": img9,
}

export function PuneCredits() {
  return <details>
    <summary>More destinations · Photos and sources</summary>
    <p>Wikimedia Commons images resized and converted to WebP. Each version keeps its original license. Coordinates are approximate.</p>
    {credits.map(c => <p key={c.name}>
      <a href={c.article}>{c.name}</a> · <a href={c.source}>{c.title}</a> by {c.author} · <a href={c.link}>{c.license}</a>
    </p>)}
  </details>
}
