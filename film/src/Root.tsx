import React from 'react';
import {Composition} from 'remotion';
import {MapFilm, FILM_FRAMES, FPS} from './MapFilm';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="MapFilm" component={MapFilm} durationInFrames={FILM_FRAMES} fps={FPS} width={1920} height={1080} />
    <Composition id="MapFilmMobile" component={MapFilm} durationInFrames={FILM_FRAMES} fps={FPS} width={1080} height={1920} />
  </>
);
