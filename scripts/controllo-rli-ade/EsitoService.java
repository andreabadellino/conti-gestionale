// Sostituto di EsitoService del modulo di controllo RLI dell'Agenzia: usato solo da controlla.sh per i test.
package it.finanze.entrate.sco.services;
import it.finanze.entrate.sco.model.Esito;
import it.finanze.entrate.sco.util.Diagnostico;
import java.util.List;
public class EsitoService {
  public EsitoService(int t) {}
  public Esito createEsito(String a, String b, String c) { return null; }
  public void deleteEsito(String a) {}
  public void setWellFormed(String a, boolean b) {} public void setWellFormed(Esito a, boolean b) {}
  public void setValid(String a, boolean b) {} public void setValid(Esito a, boolean b) {}
  public void addEsitoControllo(String a) {}
  private static void p(String w, List<Diagnostico> l) { for (Diagnostico d : l) System.out.println("XSD " + w + ": " + d.getMessageKey() + " " + d.getMessage()); }
  public void addEsitoDocumento(String a, String b, List<Diagnostico> l) { p(b, l); }
  public void addEsitoXsdIntestazione(String a, List<Diagnostico> l) { p("intestazione", l); }
  public void addEsitoXsdIntestazione(Esito a, List<Diagnostico> l) { p("intestazione", l); }
  public void addEsitoXsdDocumento(String a, String b, List<Diagnostico> l) { p(b, l); }
  public void addEsitoXsdDocumento(Esito a, String b, List<Diagnostico> l) { p(b, l); }
  public void updateEsito(Esito e) {}
  public void setCompleto(Esito e, boolean b) {}
  public void addEsitoXsdDatiGenerali(Esito a, List<Diagnostico> l) { p("datiGenerali", l); }
}
