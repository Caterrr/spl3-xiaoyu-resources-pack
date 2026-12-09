import {installSceneNavigation} from './scene-navigation.mjs';
import {applyGearMaterials} from './gear-materials.mjs';
import {cpSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
mkdirSync(root+'dist',{recursive:true});
cpSync(root+'src',root+'dist',{recursive:true});
applyGearMaterials(new URL('../dist/', import.meta.url));

installSceneNavigation(fileURLToPath(new URL('../dist', import.meta.url)));
