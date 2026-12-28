# Clanm Mouse Slits V2 — Linux Configurator

[![Release](https://img.shields.io/github/v/release/kaguya-dev/mouse-slits-v2-linux?color=00ADB5&logo=github)](https://github.com/kaguya-dev/mouse-slits-v2-linux/releases)
[![Platform](https://img.shields.io/badge/platform-Linux%20x86__64-orange?logo=linux)](https://github.com/kaguya-dev/mouse-slits-v2-linux/releases)
[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Configurador oficial e nativo para Linux do mouse gamer **Clanm Mouse Slits V2** (controlador Wuxi Instant Microelectronics **A825**, USB IDs `30fa:1040` / `30fa:1201`).

Permite configurar todos os botões, DPI, Polling Rate e os 14 modos de iluminação RGB diretamente no Linux, sem necessidade de Wine.

---

## ⚠️ Mouse travado depois de usar as versões 1.0.0 – 1.0.3

Essas versões apagavam a identidade USB gravada no mouse. Ele deixava de ser `30fa:1040` e passava a aparecer como `30fa:1201`, que o programa oficial do Windows não reconhece, então nenhum reset funcionava.

**Para recuperar:** abra a versão 1.0.4 ou mais nova, clique em **Resetar Fábrica** e depois desconecte e reconecte o mouse. Confira com `lsusb | grep -i 30fa`: deve aparecer `30fa:1040`.

---

## ⚡ Instalação Rápida

### 1. Configurar permissão USB (`udev`)

Para que o aplicativo possa se comunicar com o mouse sem precisar rodar como `sudo`, adicione a regra udev.

#### Opção A (One-liner com `curl` — Recomendado):
```bash
sudo curl -sSL https://raw.githubusercontent.com/kaguya-dev/mouse-slits-v2-linux/main/70-mouse-slits-v2.rules -o /etc/udev/rules.d/70-mouse-slits-v2.rules && sudo udevadm control --reload-rules && sudo udevadm trigger
```

#### Opção B (One-liner com `echo` — 100% autônomo):
```bash
sudo sh -c 'printf "KERNEL==\"hidraw*\", ATTRS{idVendor}==\"30fa\", ATTRS{idProduct}==\"1040\", MODE=\"0660\", TAG+=\"uaccess\"\nKERNEL==\"hidraw*\", ATTRS{idVendor}==\"30fa\", ATTRS{idProduct}==\"1201\", MODE=\"0660\", TAG+=\"uaccess\"\n" > /etc/udev/rules.d/70-mouse-slits-v2.rules' && sudo udevadm control --reload-rules && sudo udevadm trigger
```

---

### 2. Baixar e Executar o AppImage

1. Baixe o executável `Mouse-Slits-V2-1.0.4-linux-x86_64.AppImage` da aba [Releases](https://github.com/kaguya-dev/mouse-slits-v2-linux/releases).
2. Dê permissão de execução e inicie:
```bash
chmod +x Mouse-Slits-V2-1.0.4-linux-x86_64.AppImage
./Mouse-Slits-V2-1.0.4-linux-x86_64.AppImage
```

---

## 🎮 Funcionalidades

- **Mapeamento de Teclas (Botões 1 a 6)**:
  - Clique Esquerdo, Direito, Meio/Scroll, Avançar, Voltar, Troca de DPI.
  - Botão de Fogo (Fire), Clique Duplo, DPI +/-, Alternar LED e Desligar.
- **DPI e Parâmetros Avançados**:
  - 6 Estágios de DPI customizáveis de 200 a 7200 DPI.
  - Seletor de cores RGB individual por estágio de DPI.
  - Ativar/desativar estágios individuais.
  - Taxa de Relatório USB (Polling Rate): 125 Hz, 250 Hz, 500 Hz, 1000 Hz.
- **Iluminação RGB (14 Modos com Pré-visualização Animada)**:
  - 0: DPI Breathing
  - 1: Cycle Breathing
  - 2: Constant
  - 3: Flowing Water
  - 4: Mono Water
  - 5: CometTail
  - 6: Neon
  - 7: Ambilight
  - 8: Flashing
  - 9: Star Trek
  - 10: Ripple
  - 11: Enraptured
  - 12: Response
  - 13: LED Off
  - Ajuste de brilho (0 a 7), velocidade (1 a 7) e direção do fluxo.
- **Resetar Fábrica**: grava os padrões do fabricante no mouse e confere a gravação.

Macros e troca de perfil ainda não são suportadas.

---

## 🛠️ Compilação a partir do código-fonte

```bash
cd app
npm install
npm run dist
```
Os binários compilados estarão na pasta `dist/`.

---

## 📄 Licença
Distribuído sob a licença MIT.


---

## 🛠️ Mouse não reconhecido?

1. Veja o ID do seu mouse: `lsusb | grep -i 30fa`. IDs suportados: `30fa:1040` e `30fa:1201`.
2. Verifique as permissões: `ls -l /dev/hidraw*`. Se aparecer `crw------- root`, a regra udev não foi aplicada: reinstale a regra acima e **desconecte e reconecte o mouse** (às vezes é preciso relogar).
3. AppImage não abre? Rode com `--appimage-extract-and-run`. No `tar.gz`, se o sandbox reclamar, use `--no-sandbox`.
4. Outro ID? Abra uma issue com a saída de `lsusb` e de `for h in /sys/class/hidraw/hidraw*; do grep -E "HID_ID|HID_NAME" $h/device/uevent; done`.
