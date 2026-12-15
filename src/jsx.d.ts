import 'react';
declare module 'react' {
  namespace JSX { interface IntrinsicElements { [tag: `m-${string}`]: any } }
}
