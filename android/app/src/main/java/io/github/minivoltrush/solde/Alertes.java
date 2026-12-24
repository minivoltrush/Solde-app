package io.github.minivoltrush.solde;

/* Alertes de cours : quand sonnent-elles ? Pur (ni Android ni réseau), testé sur la JVM (test/alertes.js) contre la règle de l'app
   (E.alertHits, src/calc/ligne.js), qui dit d'avance combien de fois l'alerte aurait sonné : changer l'une, c'est changer l'autre.
   L'alerte sonne le jour où le cours passe le prix, ce prix compris ; elle se tait tant qu'il reste de ce côté, et sonne de nouveau s'il
   revient puis repasse. « Une seule fois » : une sonnerie, puis plus rien (l'app l'éteint à l'ouverture suivante, E.alertFired). */
final class Alertes {
  /* ce qu'on retient d'une alerte entre deux contrôles : le dernier cours vu était-il déjà passé, et la dernière sonnerie (jour ISO, cours) */
  static final class Etat { boolean in; String d; double p; }

  /* un contrôle : met l'état à jour et dit si l'alerte sonne */
  static boolean controle(Etat e, String cote, double prix, double cours, boolean uneFois, String jour) {
    boolean in = "above".equals(cote) ? cours >= prix : cours <= prix, sonne = in && !e.in && !(uneFois && e.d != null);
    e.in = in; if (sonne) { e.d = jour; e.p = cours; }
    return sonne;
  }
  static String cote(String c) { return "above".equals(c) ? "au-dessus de " : "sous "; }
}
