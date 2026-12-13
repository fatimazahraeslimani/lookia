/**
 * Legal texts: one source for the pages /confidentialite and /conditions (Legal.jsx) and for the static
 * copy to host on a fixed address (docs/social/build-legal.mjs). Describe only what the code really does.
 */
export const CONTACT = {
  editor: '', // person or company that runs LOOKIA, as it must appear in public
  email: '',  // public contact address
}

const reach = CONTACT.email ? `Écrivez à ${CONTACT.email}.` : 'L\'adresse de contact sera publiée ici avant l\'ouverture du service.'
const who = CONTACT.editor ? `LOOKIA est édité par ${CONTACT.editor}, responsable du traitement des données décrites ici.` : 'L\'identité de l\'éditeur sera publiée ici avant l\'ouverture du service.'

export const LEGAL = {
  confidentialite: {
    title: 'Politique de confidentialité',
    updated: '12 décembre 2026',
    intro: 'LOOKIA est un outil de gestion, d\'essayage virtuel et de publication pour les boutiques de mode. Cette page explique quelles données il utilise, pourquoi, et comment les faire supprimer.',
    sections: [
      ['Qui est responsable', [who, 'Chaque boutique reste responsable des données qu\'elle enregistre sur ses propres clientes et des photos qu\'elle importe.']],
      ['Les données utilisées', ['Selon ce que vous utilisez dans LOOKIA :'], [
        'Votre compte : nom, adresse e-mail, téléphone facultatif, nom de la boutique, mot de passe enregistré sous forme chiffrée irréversible.',
        'Votre boutique : produits, photos, fournisseurs, ventes, paiements, et les clientes que vous enregistrez.',
        'Les photos de personnes pour l\'essayage virtuel, importées après confirmation que la personne a donné son accord.',
        'Vos comptes Facebook, Instagram et TikTok, si vous les connectez.',
      ]],
      ['Vos comptes Facebook, Instagram et TikTok', [
        'La connexion passe par la page officielle de chaque réseau : LOOKIA ne voit jamais votre mot de passe.',
        'LOOKIA reçoit l\'identifiant, le nom et la photo de la Page ou du compte, et une autorisation d\'accès, enregistrée chiffrée. Elle sert uniquement à afficher vos comptes, à publier ce que vous avez validé et à suivre l\'état et les statistiques de ces publications.',
        'LOOKIA ne lit pas vos messages privés, ne vend pas ces données et ne les utilise pas pour de la publicité.',
        'Pour arrêter : « Réseaux sociaux », « Comptes », puis « Déconnecter ». L\'autorisation est effacée de LOOKIA. Vous pouvez aussi la retirer depuis les réglages de Facebook, d\'Instagram ou de TikTok.',
      ]],
      ['Les photos de personnes', [
        'Elles sont conservées dans un espace privé, visible seulement par votre boutique. Elles sont transmises au service d\'essayage par IA uniquement pour créer l\'image demandée.',
        'Vous pouvez supprimer une photo à tout moment : les essayages créés avec elle sont supprimés en même temps. Une image déjà publiée sur un réseau doit être retirée sur ce réseau.',
      ]],
      ['Les services extérieurs', ['LOOKIA transmet à ces services ce qui est nécessaire à la fonction que vous utilisez. Certains sont situés hors du Maroc :'], [
        'Essayage virtuel : un prestataire d\'IA reçoit la photo de la personne et celle du vêtement.',
        'Textes et fonds créés par IA : un prestataire d\'IA reçoit les informations du produit et votre demande.',
        'Publication : Meta et TikTok reçoivent les images, vidéos et textes que vous publiez.',
        'Accès au site : Cloudflare achemine les connexions lorsque LOOKIA est en ligne, et Google Fonts fournit les polices.',
      ]],
      ['Durée de conservation', ['Vos données sont gardées tant que votre compte existe. Les sessions de connexion expirées sont effacées automatiquement.']],
      ['Stockage dans votre navigateur', ['LOOKIA enregistre dans votre navigateur votre session et vos préférences d\'affichage. Il n\'utilise ni cookie publicitaire ni outil de suivi.']],
      ['Vos droits et la suppression de vos données', [
        'Conformément à la loi marocaine 09-08, vous pouvez demander à consulter, corriger ou supprimer vos données, ou vous opposer à leur utilisation.',
        `${reach} Précisez l'adresse e-mail de votre compte. Pour une suppression complète, indiquez « Suppression de mes données » : le compte, les photos et les autorisations des réseaux sociaux seront effacés.`,
        'Si vous êtes cliente d\'une boutique, adressez-vous d\'abord à cette boutique.',
      ], null, 'suppression'],
    ],
  },
  conditions: {
    title: 'Conditions d\'utilisation',
    updated: '12 décembre 2026',
    intro: 'En créant une boutique sur LOOKIA, vous acceptez les règles suivantes.',
    sections: [
      ['Le service', [who, 'LOOKIA aide les boutiques à gérer leur stock et leurs ventes, à créer des images d\'essayage par IA et à publier sur Facebook, Instagram et TikTok. Le service est en phase de lancement : il peut évoluer ou être interrompu.']],
      ['Votre compte', ['Donnez des informations exactes et gardez votre mot de passe pour vous. Vous êtes responsable de ce qui est fait depuis votre boutique, y compris par votre équipe.']],
      ['Les photos et les personnes', ['Importez uniquement des photos que vous avez le droit d\'utiliser. Pour l\'essayage virtuel, la personne photographiée doit avoir donné son accord, y compris pour la publication de l\'image.']],
      ['Les images créées par IA', ['Elles peuvent différer du vêtement réel. Vérifiez-les avant de les publier et ne les présentez pas d\'une manière qui tromperait vos clientes.']],
      ['Les publications', ['Vous décidez de ce qui est publié et vous en êtes responsable. Les règles de Facebook, d\'Instagram et de TikTok s\'appliquent. Un réseau peut refuser, limiter ou retirer une publication sans que LOOKIA puisse l\'empêcher.']],
      ['Ce qui est interdit', ['Les contenus illégaux, trompeurs, haineux ou portant atteinte à une personne, la contrefaçon, et toute tentative d\'accéder aux données d\'une autre boutique. Un compte qui ne respecte pas ces règles peut être désactivé.']],
      ['Arrêter', [`Vous pouvez cesser d'utiliser LOOKIA à tout moment et demander la suppression de votre compte. ${reach}`]],
      ['Droit applicable', ['Ces conditions sont soumises au droit marocain.']],
    ],
  },
}
