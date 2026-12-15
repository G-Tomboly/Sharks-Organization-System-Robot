import { Barlow_Condensed } from 'next/font/google';
import './globals.css';
import './visual-refresh.css';
import './sharks-brand.css';
const display = Barlow_Condensed({weight:'700',subsets:['latin'],display:'swap',variable:'--sos-display'});
export const metadata={title:'SOS · Sharks Organization System #9199',icons:{icon:'/sharks-9199.png'},description:'Gestão da equipe Sharks #9199'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="pt-BR"><body className={display.variable}>{children}</body></html>}
