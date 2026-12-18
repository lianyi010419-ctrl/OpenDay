import vue from '@vitejs/plugin-vue'
export default {base:"/teamflow/",plugins:[vue()],server:{proxy:{'/api':'http://localhost:8082'}}}

