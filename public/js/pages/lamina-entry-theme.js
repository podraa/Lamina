(()=>{
 'use strict';
 // New accounts and all unauthenticated pages start in the same default
 // workspace palette. Explicit account theme choices remain account-scoped.
 const theme=window.SBLTheme?.resolve('snowfall');if(!theme)return;
 const {roles,dark}=window.SBLTheme.workspacePalette(theme),design=window.SBLTheme.designPalette(theme),root=document.documentElement,body=document.body;
 for(const [key,value] of Object.entries(roles))if(/^#[0-9a-f]{6}$/i.test(value||''))body.style.setProperty('--'+key,value);
 for(const [key,value] of Object.entries(design.roles))body.style.setProperty('--dv-'+key,value);
 body.dataset.theme='palette';body.dataset.paletteMode=dark?'dark':'light';body.dataset.dvPanelBorder=String(design.panelBorder);
 body.style.setProperty('--panel',roles.surface);body.style.setProperty('--accent-text',roles['accent-ink']);body.style.setProperty('--visual',roles['surface-2']);
 root.style.colorScheme=dark?'dark':'light';
})();
