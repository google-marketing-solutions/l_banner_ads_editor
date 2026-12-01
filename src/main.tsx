/**
 * @license
 * Copyright 2026 Google LLC.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import './index.css';

import * as React from 'react';
import {StrictMode, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';

import {App} from './App';
import {AspectConverterPage} from './components/AspectConverter';

/** Address-bar hash that opens the aspect ratio converter. */
const CONVERTER_HASH = '#/convert';

/** Shows the aspect ratio converter at `#/convert`, the editor otherwise. */
function Root(): React.ReactElement {
  const [hash, setHash] = useState(window.location.hash);

  useEffect(() => {
    const onHashChange = (): void => {
      setHash(window.location.hash);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  return hash === CONVERTER_HASH ? <AspectConverterPage /> : <App />;
}

const rootElement = document.getElementById('root');
if (rootElement != null) {
  createRoot(rootElement).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
}
