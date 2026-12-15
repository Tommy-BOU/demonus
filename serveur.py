# Serveur local de Demonus : comme `python -m http.server`, mais avec des
# en-têtes anti-cache pour que le navigateur recharge toujours la dernière
# version du jeu après une mise à jour.
import http.server
import socketserver

PORT = 8741


class Gestionnaire(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()


with socketserver.TCPServer(("", PORT), Gestionnaire) as serveur:
    print(f"Demonus servi sur http://localhost:{PORT}  (Ctrl+C pour arrêter)")
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass
