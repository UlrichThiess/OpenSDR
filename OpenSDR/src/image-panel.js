import { language } from './i18n.js';

const lang = ['de','en','fr','it','es','nl','pl','pt'].indexOf(language);
const labels = {
    waiting:['Warte...','Waiting...','En attente...','In attesa...','Esperando...','Wachten...','Oczekiwanie...','A aguardar...'],
    stopped:['Angehalten','Stopped','Arrêté','Fermo','Detenido','Gestopt','Zatrzymano','Parado'],
    error:['Decoder gestoppt','Decoder stopped','Décodeur arrêté','Decoder fermo','Decodificador detenido','Decoder gestopt','Dekoder zatrzymany','Descodificador parado'],
    saveError:['PNG-Export fehlgeschlagen','PNG export failed','Échec de l’export PNG','Esportazione PNG non riuscita','Error al exportar PNG','PNG-export mislukt','Błąd eksportu PNG','Falha na exportação PNG'],
    autosave:['Autospeichern','Autosave','Enregistrement auto','Salvataggio automatico','Guardado automático','Automatisch opslaan','Autozapis','Guardar automaticamente'],
    save:['Bild als PNG speichern','Save image as PNG','Enregistrer en PNG','Salva come PNG','Guardar como PNG','Opslaan als PNG','Zapisz jako PNG','Guardar como PNG']
};
export const imageText = key => labels[key][lang];

export function savePng(canvas,name,status) {
    canvas.toBlob(blob => {
        if (!blob) { status.textContent = imageText('saveError'); return; }
        const link = document.createElement('a');
        link.download = name;
        link.href = URL.createObjectURL(blob);
        document.body.append(link);
        try { link.click(); }
        finally {
            link.remove();
            setTimeout(() => URL.revokeObjectURL(link.href),60000);
        }
    },'image/png');
}
