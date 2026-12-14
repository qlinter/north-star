import { Suspense } from 'react';
import { Research } from '../../components/research';
export const metadata = { title: '研究' };
export default function Topics() {
  return (
    <Suspense fallback={<h1>研究</h1>}>
      <Research />
    </Suspense>
  );
}
