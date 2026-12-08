; Instalador de Avivo: sin la versión abajo y con pantalla de bienvenida (franja lateral build/installerSidebar.bmp).
!macro customHeader
  BrandingText "Avivo"
!macroend

!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "Bem-vindo ao Avivo"
  !define MUI_WELCOMEPAGE_TEXT "Projeção para a igreja: letras, Bíblia, vídeos, fundos e transmissão.$\r$\n$\r$\nClique em Próximo para instalar."
  !insertmacro MUI_PAGE_WELCOME
!macroend
