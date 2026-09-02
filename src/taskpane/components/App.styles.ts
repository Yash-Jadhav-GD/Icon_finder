import { makeStyles } from '@fluentui/react-components';

export const useStyles = makeStyles({
  root: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', minHeight: '100vh', boxSizing: 'border-box' },
  searchBox: { width: '100%' },
  suggestRow: { display: 'flex', gap: '8px', alignItems: 'center' },
  iconGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(48px, 1fr))', gap: '12px', marginTop: '16px' },
  iconCard: { display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '8px', cursor: 'pointer', borderRadius: '4px', '&:hover': { backgroundColor: '#f3f2f1' } },
  iconImg: { width: '32px', height: '32px', objectFit: 'contain' },
  divider: { gridColumn: '1 / -1', paddingTop: '16px', paddingBottom: '8px', borderBottom: '1px solid #edebe9', marginBottom: '8px', fontWeight: 'bold', color: '#605e5c' },
  toast: { position: 'fixed', bottom: '20px', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#323130', color: 'white', padding: '12px 24px', borderRadius: '4px', zIndex: 1000, boxShadow: '0 4px 8px rgba(0,0,0,0.2)', opacity: 0, transition: 'opacity 0.3s ease-in-out', pointerEvents: 'none' },
  toastVisible: { opacity: 1 },
  suggestionStrip: { backgroundColor: '#f3f2f1', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' },
  suggestionRow: { display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px', borderBottom: '1px solid #edebe9', paddingBottom: '12px', paddingTop: '4px' },
  suggestionText: { fontWeight: 'bold', color: '#323130', marginBottom: '4px' },
  suggestionIcons: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  suggestionCard: { display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '6px', cursor: 'pointer', borderRadius: '4px', border: '2px solid transparent', '&:hover': { backgroundColor: '#e1dfdd' } },
  suggestionCardSelected: { border: '2px solid #0f6cbd', backgroundColor: '#e1dfdd' },
  confirmBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }
});